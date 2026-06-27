use sqlx::Sqlite;
use crate::app_state::AppState;
use crate::kardex::models::{InsertarKardexInput, KardexEntry};

/// Función helper interna — NO es un comando Tauri.
/// Inserta un movimiento de kardex dentro de una transacción existente,
/// permitiendo que sea parte atómica de operaciones más grandes (ventas, compras).
pub async fn insertar_movimiento_kardex(
    tx: &mut sqlx::Transaction<'_, Sqlite>,
    input: InsertarKardexInput,
) -> Result<(), String> {
    sqlx::query(
        "INSERT INTO kardex
            (producto_id, tipo_movimiento, cantidad, stock_anterior, stock_posterior, motivo, referencia_id)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7);",
    )
    .bind(input.producto_id)
    .bind(&input.tipo_movimiento)
    .bind(input.cantidad)
    .bind(input.stock_anterior)
    .bind(input.stock_posterior)
    .bind(&input.motivo)
    .bind(input.referencia_id)
    .execute(&mut **tx)
    .await
    .map_err(|e| format!("Error al insertar movimiento en kardex: {}", e))?;

    Ok(())
}

/// Retorna los últimos 100 movimientos de kardex para un producto dado.
#[tauri::command]
pub async fn obtener_kardex_producto(
    producto_id: i32,
    state: tauri::State<'_, AppState>,
) -> Result<Vec<KardexEntry>, String> {
    sqlx::query_as::<_, KardexEntry>(
        "SELECT id, producto_id, tipo_movimiento, cantidad,
                stock_anterior, stock_posterior, motivo, referencia_id, fecha
         FROM kardex
         WHERE producto_id = ?1
         ORDER BY fecha DESC
         LIMIT 100;",
    )
    .bind(producto_id)
    .fetch_all(&state.db_pool)
    .await
    .map_err(|e| format!("Error al obtener kardex del producto {}: {}", producto_id, e))
}
