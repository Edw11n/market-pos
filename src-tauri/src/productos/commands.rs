use sqlx::Row;
use crate::app_state::AppState;
use crate::kardex::commands::insertar_movimiento_kardex;
use crate::kardex::models::InsertarKardexInput;
use crate::productos::models::{Producto, RegistrarProductoInput};

/// Busca un producto por código de barras exacto.
#[tauri::command]
pub async fn buscar_producto_local(
    codigo: String,
    state: tauri::State<'_, AppState>,
) -> Result<Producto, String> {
    sqlx::query_as::<_, Producto>(
        "SELECT id, codigo, nombre, precio, precio_compra, stock
         FROM productos
         WHERE codigo = ?1;",
    )
    .bind(&codigo)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(|e| format!("Error de BD al buscar producto '{}': {}", codigo, e))?
    .ok_or_else(|| "Producto no registrado".to_string())
}

/// Busca productos cuyo nombre contenga el texto indicado (LIKE %texto%).
/// Limitado a 10 resultados para garantizar velocidad en tiempo real.
#[tauri::command]
pub async fn buscar_productos_por_nombre(
    nombre: String,
    state: tauri::State<'_, AppState>,
) -> Result<Vec<Producto>, String> {
    if nombre.trim().is_empty() {
        return Ok(vec![]);
    }
    sqlx::query_as::<_, Producto>(
        "SELECT id, codigo, nombre, precio, precio_compra, stock
         FROM productos
         WHERE nombre LIKE '%' || ?1 || '%'
         ORDER BY nombre ASC
         LIMIT 10;",
    )
    .bind(nombre.trim())
    .fetch_all(&state.db_pool)
    .await
    .map_err(|e| format!("Error al buscar productos por nombre: {}", e))
}

/// Registra un producto nuevo o repone stock de uno existente.
///
/// ## Algoritmo de Costo Promedio Ponderado (CPP)
/// Al reponer mercancía, el nuevo `precio_compra` se calcula con la fórmula:
///   `NUEVO_CPP = ((stock_actual * CPP_actual) + (cantidad_nueva * costo_nuevo))
///               / (stock_actual + cantidad_nueva)`
///
/// Esto garantiza que el costo registrado refleje el promedio real de todo el
/// inventario existente, sin importar cuántas tandas distintas haya habido.
#[tauri::command]
pub async fn registrar_producto_local(
    producto: RegistrarProductoInput,
    state: tauri::State<'_, AppState>,
) -> Result<String, String> {
    // ── 1. Leer estado actual del producto (stock + CPP vigente) ─────────────
    // Una sola query para obtener todo lo necesario para el cálculo del CPP.
    let datos_actuales = sqlx::query(
        "SELECT stock, precio_compra FROM productos WHERE codigo = ?1;",
    )
    .bind(&producto.codigo)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(|e| format!("Error al consultar datos previos del producto '{}': {}", producto.codigo, e))?;

    let (stock_anterior, cpp_actual, es_nuevo) = match datos_actuales {
        None => (0_i32, 0.0_f64, true),
        Some(row) => {
            let s: i32 = row.try_get("stock").unwrap_or(0);
            let c: f64 = row.try_get("precio_compra").unwrap_or(0.0);
            (s, c, false)
        }
    };

    // ── 2. Calcular el nuevo CPP ─────────────────────────────────────────────
    // Para un producto nuevo o sin stock restante, el CPP es el costo de la tanda.
    // Para reposición, se pondera el inventario existente con el nuevo ingreso.
    let cpp_nuevo: f64 = if es_nuevo || stock_anterior == 0 {
        producto.precio_compra
    } else {
        let valor_inventario_existente = stock_anterior as f64 * cpp_actual;
        let valor_nueva_tanda          = producto.stock as f64   * producto.precio_compra;
        (valor_inventario_existente + valor_nueva_tanda)
            / (stock_anterior as f64 + producto.stock as f64)
    };

    let stock_posterior = if es_nuevo {
        producto.stock
    } else {
        stock_anterior + producto.stock
    };

    // ── 3. Iniciar transacción ────────────────────────────────────────────────
    let mut tx = state
        .db_pool
        .begin()
        .await
        .map_err(|e| format!("No se pudo iniciar la transacción: {}", e))?;

    // ── 4. UPSERT con CPP calculado por Rust ─────────────────────────────────
    // precio_compra recibe el CPP ponderado, no el costo crudo de la tanda.
    sqlx::query(
        "INSERT INTO productos (codigo, nombre, precio, precio_compra, stock)
         VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(codigo) DO UPDATE SET
             nombre        = excluded.nombre,
             precio        = excluded.precio,
             precio_compra = excluded.precio_compra,
             stock         = productos.stock + excluded.stock;",
    )
    .bind(&producto.codigo)
    .bind(&producto.nombre)
    .bind(producto.precio_venta)
    .bind(cpp_nuevo)       // ← CPP ponderado, no el precio de la tanda en bruto
    .bind(producto.stock)
    .execute(&mut *tx)
    .await
    .map_err(|e| format!("Error al guardar el producto en BD: {}", e))?;

    // ── 5. Obtener ID (necesario para el kardex) ──────────────────────────────
    let producto_id: i32 = sqlx::query_scalar(
        "SELECT id FROM productos WHERE codigo = ?1;",
    )
    .bind(&producto.codigo)
    .fetch_one(&mut *tx)
    .await
    .map_err(|e| format!("Error al obtener ID del producto '{}': {}", producto.codigo, e))?;

    // ── 6. Kardex dentro de la misma transacción ──────────────────────────────
    insertar_movimiento_kardex(
        &mut tx,
        InsertarKardexInput {
            producto_id,
            tipo_movimiento: "entrada_compra".to_string(),
            cantidad: producto.stock,
            stock_anterior,
            stock_posterior,
            motivo: Some(format!(
                "Ingreso: {} u. CPP anterior: {:.2} → CPP nuevo: {:.2}",
                producto.stock, cpp_actual, cpp_nuevo
            )),
            referencia_id: None,
        },
    )
    .await?;

    // ── 7. Commit ─────────────────────────────────────────────────────────────
    tx.commit()
        .await
        .map_err(|e| format!("Error al confirmar el registro del producto: {}", e))?;

    Ok(format!(
        "Producto '{}' procesado. {} u. ingresadas. Stock total: {}. CPP actualizado: {:.2}.",
        producto.nombre, producto.stock, stock_posterior, cpp_nuevo
    ))
}
