use std::io::Write;
use std::net::{TcpStream, ToSocketAddrs};
use std::time::Duration;
use sqlx::Row;
use crate::app_state::AppState;
use crate::ventas::models::DetalleVentaItem;

// ── Constantes ESC/POS ──────────────────────────────────────────────────────

/// ESC @ — Inicializar impresora (reset)
const INIT: [u8; 2] = [0x1B, 0x40];

/// ESC a 1 — Alinear al centro
const CENTRAR: [u8; 3] = [0x1B, 0x61, 0x01];

/// ESC a 0 — Alinear a la izquierda
const IZQUIERDA: [u8; 3] = [0x1B, 0x61, 0x00];

/// ESC ! 0x08 — Activar negrita (double-strike)
const NEGRITA_ON: [u8; 3] = [0x1B, 0x21, 0x08];

/// ESC ! 0x00 — Desactivar negrita
const NEGRITA_OFF: [u8; 3] = [0x1B, 0x21, 0x00];

/// GS V 66 3 — Corte parcial de papel
const CORTE: [u8; 4] = [0x1D, 0x56, 0x42, 0x03];

/// ESC p 0 25 250 — Pulso para apertura de cajón monedero
const PULSO_CAJON: [u8; 5] = [0x1B, 0x70, 0x00, 0x19, 0xFA];

// ── Helper: agregar texto + salto de línea ──────────────────────────────────

fn push_line(buf: &mut Vec<u8>, texto: &str) {
    buf.extend_from_slice(texto.as_bytes());
    buf.push(b'\n');
}

// ── Helper: conectar y enviar bytes por TCP con timeouts ────────────────────

fn enviar_por_tcp(addr: &str, datos: &[u8]) -> Result<(), String> {
    // Resolver la dirección antes de conectar para dar un error más claro
    let socket_addr = addr
        .to_socket_addrs()
        .map_err(|e| format!("Dirección de impresora inválida '{}': {}", addr, e))?
        .next()
        .ok_or_else(|| format!("No se pudo resolver la dirección '{}'.", addr))?;

    // Timeout de conexión: 3 segundos (falla rápido si el emulador no está activo)
    let mut stream = TcpStream::connect_timeout(&socket_addr, Duration::from_secs(3))
        .map_err(|e| format!(
            "No se pudo conectar a la impresora en '{}': {}. \
             Verifique que el emulador ESC/POS esté activo en ese host y puerto.",
            addr, e
        ))?;

    // Timeout de escritura: 5 segundos
    stream
        .set_write_timeout(Some(Duration::from_secs(5)))
        .map_err(|e| format!("Error al configurar timeout de escritura: {}", e))?;

    stream
        .write_all(datos)
        .map_err(|e| format!("Error al enviar datos ESC/POS a '{}': {}", addr, e))?;

    // Flush explícito para garantizar que todos los bytes salgan antes de cerrar el socket
    stream
        .flush()
        .map_err(|e| format!("Error al vaciar el buffer de red hacia '{}': {}", addr, e))?;

    Ok(())
}

// ── Comando principal ───────────────────────────────────────────────────────

/// Genera e imprime el ticket de una venta en una impresora térmica ESC/POS
/// accesible vía TCP (red o emulador virtual).
///
/// # Parámetros
/// - `venta_id`: ID de la venta a imprimir.
/// - `printer_address`: Dirección `"host:puerto"` de la impresora o emulador.
///   Para el emulador virtual local usar `"127.0.0.1:9100"`.
#[tauri::command]
pub async fn imprimir_ticket(
    venta_id: i64,
    printer_address: String,
    state: tauri::State<'_, AppState>,
) -> Result<String, String> {
    // ── 1. Obtener cabecera de la venta ──────────────────────────────────────
    let row = sqlx::query(
        "SELECT id, fecha, total, metodo_pago, monto_pagado, cambio_entregado
         FROM ventas
         WHERE id = ?1;",
    )
    .bind(venta_id)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(|e| format!("Error al buscar la venta #{}: {}", venta_id, e))?
    .ok_or_else(|| format!("No existe la venta con ID {}.", venta_id))?;

    let fecha: String         = row.try_get("fecha").unwrap_or_default();
    let total: f64            = row.try_get("total").unwrap_or(0.0);
    let metodo_pago: String   = row.try_get("metodo_pago").unwrap_or_default();
    let monto_pagado: f64     = row.try_get("monto_pagado").unwrap_or(0.0);
    let cambio_entregado: f64 = row.try_get("cambio_entregado").unwrap_or(0.0);

    // ── 2. Obtener líneas de detalle ─────────────────────────────────────────
    let items = sqlx::query_as::<_, DetalleVentaItem>(
        "SELECT p.nombre, vd.cantidad, vd.precio_unitario, vd.subtotal
         FROM venta_detalles vd
         JOIN productos p ON p.id = vd.producto_id
         WHERE vd.venta_id = ?1
         ORDER BY vd.id ASC;",
    )
    .bind(venta_id)
    .fetch_all(&state.db_pool)
    .await
    .map_err(|e| format!("Error al obtener detalles de la venta #{}: {}", venta_id, e))?;

    // ── 3. Construir buffer ESC/POS ──────────────────────────────────────────
    let mut buf: Vec<u8> = Vec::with_capacity(1024);

    // Inicializar impresora
    buf.extend_from_slice(&INIT);

    // Encabezado del negocio
    buf.extend_from_slice(&CENTRAR);
    buf.extend_from_slice(&NEGRITA_ON);
    push_line(&mut buf, "    MINI MERCADO    ");
    buf.extend_from_slice(&NEGRITA_OFF);
    push_line(&mut buf, "  Sistema POS v1.0  ");
    push_line(&mut buf, "================================");

    // Datos de la venta
    buf.extend_from_slice(&IZQUIERDA);
    push_line(&mut buf, &format!("Venta #: {:<8}  {}", venta_id, fecha));
    buf.extend_from_slice(&CENTRAR);
    push_line(&mut buf, "--------------------------------");

    // Cabecera de columnas
    buf.extend_from_slice(&IZQUIERDA);
    push_line(&mut buf, "PRODUCTO             CANT   PRECIO     TOTAL");

    // Líneas de ítems
    for item in &items {
        // Truncar nombre a 20 caracteres para que quepa en 48 columnas
        let nombre_str: String;
        let nombre = if item.nombre.chars().count() > 20 {
            nombre_str = item.nombre.chars().take(20).collect();
            nombre_str.as_str()
        } else {
            &item.nombre
        };

        push_line(
            &mut buf,
            &format!(
                "{:<20} {:>3}  {:>8.0}  {:>8.0}",
                nombre, item.cantidad, item.precio_unitario, item.subtotal
            ),
        );
    }

    // Totales
    buf.extend_from_slice(&CENTRAR);
    push_line(&mut buf, "================================");
    buf.extend_from_slice(&NEGRITA_ON);
    push_line(&mut buf, &format!("TOTAL:         $ {:>10.0}", total));
    buf.extend_from_slice(&NEGRITA_OFF);
    buf.extend_from_slice(&IZQUIERDA);
    push_line(
        &mut buf,
        &format!(
            "Pago: {:<12}  Recibido: $ {:>7.0}",
            metodo_pago, monto_pagado
        ),
    );
    buf.extend_from_slice(&NEGRITA_ON);
    push_line(
        &mut buf,
        &format!("CAMBIO:        $ {:>10.0}", cambio_entregado),
    );
    buf.extend_from_slice(&NEGRITA_OFF);

    // Pie del ticket
    buf.extend_from_slice(&CENTRAR);
    push_line(&mut buf, "================================");
    push_line(&mut buf, " ¡Gracias por su compra! ");
    push_line(&mut buf, "    Vuelva pronto :)    ");
    // Espaciado antes del corte
    push_line(&mut buf, "");
    push_line(&mut buf, "");
    push_line(&mut buf, "");

    // Corte de papel y pulso de cajón monedero
    buf.extend_from_slice(&CORTE);
    buf.extend_from_slice(&PULSO_CAJON);

    // ── 4. Enviar buffer a la impresora vía TCP ──────────────────────────────
    // Ejecutamos el envío en un hilo bloqueante para no bloquear el runtime async
    let addr = printer_address.clone();
    let buf_clone = buf.clone();
    tokio::task::spawn_blocking(move || enviar_por_tcp(&addr, &buf_clone))
        .await
        .map_err(|e| format!("Error interno al lanzar tarea de impresión: {}", e))??;

    Ok(format!(
        "Ticket de venta #{} enviado correctamente a '{}'.",
        venta_id, printer_address
    ))
}
