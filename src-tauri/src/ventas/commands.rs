use sqlx::Row;
use crate::app_state::AppState;
use crate::ventas::models::{DetalleVenta, DetalleVentaItem, RegistrarVentaInput, VentaRegistrada};
use crate::kardex::commands::insertar_movimiento_kardex;
use crate::kardex::models::InsertarKardexInput;

// ─────────────────────────────────────────────────────────────────────────────
// Datos intermedios calculados por el backend en la Fase 1.
// Definir aquí evita pasar múltiples vectores paralelos entre fases.
// ─────────────────────────────────────────────────────────────────────────────
struct ItemCalculado {
    producto_id: i32,
    cantidad: i32,
    precio_unitario: f64,
    /// CPP del producto en el instante exacto de la venta (fotografía histórica).
    precio_compra_historico: f64,
    /// Subtotal calculado por Rust: cantidad × precio_unitario.
    subtotal: f64,
    stock_anterior: i32,
    stock_posterior: i32,
}

/// Registra una venta completa de forma atómica con tres fases ordenadas:
///
/// **Fase 1 — Lectura y validación (dentro de la tx):**
///   Lee `stock` y `precio_compra` (CPP) de cada producto, valida disponibilidad,
///   calcula subtotales y acumula el `total_real`. El backend NO confía en el
///   `total` enviado por el frontend.
///
/// **Fase 2 — Escritura de cabecera:**
///   Inserta la fila en `ventas` usando `total_real` y `cambio_entregado`
///   calculados exclusivamente en Rust.
///
/// **Fase 3 — Escritura de detalles:**
///   Inserta en `venta_detalles` con `precio_compra_historico`, descuenta
///   stock y registra cada movimiento en el kardex.
#[tauri::command]
pub async fn registrar_venta_local(
    input: RegistrarVentaInput,
    state: tauri::State<'_, AppState>,
) -> Result<VentaRegistrada, String> {
    // ── Validar turno (fuera de transacción para fallo rápido) ────────────────
    let turno_estado: Option<String> = sqlx::query_scalar(
        "SELECT estado FROM turnos WHERE id = ?1;",
    )
    .bind(input.turno_id)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(|e| format!("Error al verificar turno: {}", e))?;

    match turno_estado.as_deref() {
        Some("abierto") => {}
        Some(estado) => {
            return Err(format!(
                "No se puede registrar la venta: el turno ID {} está '{}'. Abra un turno primero.",
                input.turno_id, estado
            ));
        }
        None => {
            return Err(format!(
                "No existe el turno con ID {}. Abra un turno primero.",
                input.turno_id
            ));
        }
    }

    // ── Iniciar transacción ───────────────────────────────────────────────────
    let mut tx = state
        .db_pool
        .begin()
        .await
        .map_err(|e| format!("No se pudo iniciar la transacción: {}", e))?;

    // ────────────────────────────────────────────────────────────────────────
    // FASE 1: Leer, validar y calcular — Rust es la fuente de verdad
    // Todos los reads ocurren dentro de la misma transacción para evitar que
    // una venta concurrente modifique el stock entre la lectura y la escritura.
    // ────────────────────────────────────────────────────────────────────────
    let mut items_calc: Vec<ItemCalculado> = Vec::with_capacity(input.items.len());
    let mut total_real: f64 = 0.0;

    for item in &input.items {
        // Leer stock actual y CPP del producto dentro de la transacción
        let row = sqlx::query(
            "SELECT stock, precio_compra FROM productos WHERE id = ?1;",
        )
        .bind(item.producto_id)
        .fetch_optional(&mut *tx)
        .await
        .map_err(|e| format!(
            "Error al leer datos del producto ID {}: {}",
            item.producto_id, e
        ))?
        .ok_or_else(|| format!("No existe el producto con ID {}.", item.producto_id))?;

        let stock_anterior: i32 = row
            .try_get("stock")
            .map_err(|e| format!("Error al leer stock del producto ID {}: {}", item.producto_id, e))?;

        // precio_compra contiene el CPP ponderado actualizado en el último ingreso
        let precio_compra_historico: f64 = row.try_get("precio_compra").unwrap_or(0.0);

        // Validar stock suficiente antes de comprometer cualquier escritura
        if stock_anterior < item.cantidad {
            return Err(format!(
                "Stock insuficiente para el producto ID {}. \
                 Disponible: {}, solicitado: {}.",
                item.producto_id, stock_anterior, item.cantidad
            ));
        }

        // Rust calcula el subtotal — el valor del frontend se ignora intencionalmente
        let subtotal = (item.cantidad as f64) * item.precio_unitario;
        total_real += subtotal;

        items_calc.push(ItemCalculado {
            producto_id:             item.producto_id,
            cantidad:                item.cantidad,
            precio_unitario:         item.precio_unitario,
            precio_compra_historico,
            subtotal,
            stock_anterior,
            stock_posterior:         stock_anterior - item.cantidad,
        });
    }

    // El cambio también se calcula sobre total_real, nunca sobre input.total
    // max(0.0) evita cambio negativo por error de punto flotante en transferencias
    let cambio_entregado = (input.monto_pagado - total_real).max(0.0);

    // ────────────────────────────────────────────────────────────────────────
    // FASE 2: Insertar cabecera de venta con totales certificados por Rust
    // ────────────────────────────────────────────────────────────────────────
    let resultado_venta = sqlx::query(
        "INSERT INTO ventas (total, turno_id, metodo_pago, monto_pagado, cambio_entregado)
         VALUES (?1, ?2, ?3, ?4, ?5);",
    )
    .bind(total_real)        // ← total calculado por Rust, no por el frontend
    .bind(input.turno_id)
    .bind(&input.metodo_pago)
    .bind(input.monto_pagado)
    .bind(cambio_entregado)  // ← cambio también calculado por Rust
    .execute(&mut *tx)
    .await
    .map_err(|e| format!("Error al registrar la cabecera de venta: {}", e))?;

    let venta_id = resultado_venta.last_insert_rowid();

    // ────────────────────────────────────────────────────────────────────────
    // FASE 3: Escribir detalles, descontar stock y registrar kardex
    // Los datos ya están validados y calculados — esta fase solo persiste.
    // ────────────────────────────────────────────────────────────────────────
    for item_calc in &items_calc {
        // Insertar detalle con precio_compra_historico (foto del CPP al vender)
        sqlx::query(
            "INSERT INTO venta_detalles
                 (venta_id, producto_id, cantidad, precio_unitario, subtotal, precio_compra_historico)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6);",
        )
        .bind(venta_id)
        .bind(item_calc.producto_id)
        .bind(item_calc.cantidad)
        .bind(item_calc.precio_unitario)
        .bind(item_calc.subtotal)
        .bind(item_calc.precio_compra_historico)
        .execute(&mut *tx)
        .await
        .map_err(|e| format!(
            "Error al insertar detalle del producto ID {}: {}",
            item_calc.producto_id, e
        ))?;

        // Descontar stock
        sqlx::query(
            "UPDATE productos SET stock = stock - ?1 WHERE id = ?2;",
        )
        .bind(item_calc.cantidad)
        .bind(item_calc.producto_id)
        .execute(&mut *tx)
        .await
        .map_err(|e| format!(
            "Error al descontar inventario del producto ID {}: {}",
            item_calc.producto_id, e
        ))?;

        // Registrar en kardex (dentro de la misma transacción)
        insertar_movimiento_kardex(
            &mut tx,
            InsertarKardexInput {
                producto_id:    item_calc.producto_id,
                tipo_movimiento: "salida_venta".to_string(),
                cantidad:        item_calc.cantidad,
                stock_anterior:  item_calc.stock_anterior,
                stock_posterior: item_calc.stock_posterior,
                motivo:          None,
                referencia_id:   Some(venta_id),
            },
        )
        .await?;
    }

    // ── Confirmar todo o revertir si algo falló ───────────────────────────────
    tx.commit()
        .await
        .map_err(|e| format!("Error al confirmar la venta en disco: {}", e))?;

    Ok(VentaRegistrada {
        venta_id,
        cambio_entregado,
        mensaje: format!(
            "Venta #{} registrada. Total: $ {:.0}. Cambio: $ {:.0}.",
            venta_id, total_real, cambio_entregado
        ),
    })
}

/// Retorna el detalle completo de una venta: cabecera + líneas de producto.
#[tauri::command]
pub async fn obtener_detalle_venta(
    venta_id: i64,
    state: tauri::State<'_, AppState>,
) -> Result<DetalleVenta, String> {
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

    let fecha: String            = row.try_get("fecha").unwrap_or_default();
    let total: f64               = row.try_get("total").unwrap_or(0.0);
    let metodo_pago: String      = row.try_get("metodo_pago").unwrap_or_default();
    let monto_pagado: f64        = row.try_get("monto_pagado").unwrap_or(0.0);
    let cambio_entregado: f64    = row.try_get("cambio_entregado").unwrap_or(0.0);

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

    Ok(DetalleVenta {
        venta_id,
        fecha,
        total,
        metodo_pago,
        monto_pagado,
        cambio_entregado,
        items,
    })
}
