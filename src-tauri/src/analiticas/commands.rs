use sqlx::Row;
use crate::app_state::AppState;

/// Devuelve las ventas del día actual agrupadas por método de pago,
/// junto con el total general y el número de transacciones.
#[tauri::command]
pub async fn obtener_resumen_diario(
    state: tauri::State<'_, AppState>,
) -> Result<serde_json::Value, String> {
    let row = sqlx::query(
        "SELECT
            COALESCE(SUM(CASE WHEN metodo_pago = 'efectivo'      THEN total ELSE 0 END), 0.0) AS total_efectivo,
            COALESCE(SUM(CASE WHEN metodo_pago = 'transferencia' THEN total ELSE 0 END), 0.0) AS total_transferencia,
            COALESCE(SUM(CASE WHEN metodo_pago = 'mixto'         THEN total ELSE 0 END), 0.0) AS total_mixto,
            COALESCE(SUM(total), 0.0) AS total_general,
            COUNT(*) AS num_ventas
         FROM ventas
         WHERE date(fecha) = date('now', 'localtime');",
    )
    .fetch_one(&state.db_pool)
    .await
    .map_err(|e| format!("Error al calcular el resumen diario: {}", e))?;

    let total_efectivo: f64 = row.try_get("total_efectivo").unwrap_or(0.0);
    let total_transferencia: f64 = row.try_get("total_transferencia").unwrap_or(0.0);
    let total_mixto: f64 = row.try_get("total_mixto").unwrap_or(0.0);
    let total_general: f64 = row.try_get("total_general").unwrap_or(0.0);
    let num_ventas: i64 = row.try_get("num_ventas").unwrap_or(0);

    Ok(serde_json::json!({
        "total_efectivo":      total_efectivo,
        "total_transferencia": total_transferencia,
        "total_mixto":         total_mixto,
        "total_general":       total_general,
        "num_ventas":          num_ventas
    }))
}

/// Devuelve los N productos más vendidos en el mes en curso,
/// ordenados de mayor a menor por cantidad vendida.
#[tauri::command]
pub async fn obtener_top_productos(
    limite: i64,
    state: tauri::State<'_, AppState>,
) -> Result<Vec<serde_json::Value>, String> {
    let filas = sqlx::query(
        "SELECT p.nombre,
                p.codigo,
                COALESCE(SUM(vd.cantidad), 0)  AS total_vendido,
                COALESCE(SUM(vd.subtotal), 0.0) AS ingresos
         FROM productos p
         LEFT JOIN venta_detalles vd ON vd.producto_id = p.id
         LEFT JOIN ventas v
               ON  v.id = vd.venta_id
               AND strftime('%Y-%m', v.fecha) = strftime('%Y-%m', 'now', 'localtime')
         GROUP BY p.id
         ORDER BY total_vendido DESC
         LIMIT ?1;",
    )
    .bind(limite)
    .fetch_all(&state.db_pool)
    .await
    .map_err(|e| format!("Error al obtener top productos: {}", e))?;

    let resultado: Vec<serde_json::Value> = filas
        .iter()
        .map(|row| {
            let nombre: String = row.try_get("nombre").unwrap_or_default();
            let codigo: String = row.try_get("codigo").unwrap_or_default();
            let total_vendido: i64 = row.try_get("total_vendido").unwrap_or(0);
            let ingresos: f64 = row.try_get("ingresos").unwrap_or(0.0);
            serde_json::json!({
                "nombre":        nombre,
                "codigo":        codigo,
                "total_vendido": total_vendido,
                "ingresos":      ingresos
            })
        })
        .collect();

    Ok(resultado)
}

/// Devuelve los productos con stock igual o inferior al umbral indicado,
/// ordenados de menor a mayor stock (los más críticos primero).
#[tauri::command]
pub async fn obtener_alertas_stock(
    stock_minimo: i32,
    state: tauri::State<'_, AppState>,
) -> Result<Vec<serde_json::Value>, String> {
    let filas = sqlx::query(
        "SELECT id, codigo, nombre, stock
         FROM productos
         WHERE stock <= ?1
         ORDER BY stock ASC;",
    )
    .bind(stock_minimo)
    .fetch_all(&state.db_pool)
    .await
    .map_err(|e| format!("Error al obtener alertas de stock: {}", e))?;

    let resultado: Vec<serde_json::Value> = filas
        .iter()
        .map(|row| {
            let id: i64 = row.try_get("id").unwrap_or(0);
            let codigo: String = row.try_get("codigo").unwrap_or_default();
            let nombre: String = row.try_get("nombre").unwrap_or_default();
            let stock: i32 = row.try_get("stock").unwrap_or(0);
            serde_json::json!({
                "id":     id,
                "codigo": codigo,
                "nombre": nombre,
                "stock":  stock
            })
        })
        .collect();

    Ok(resultado)
}

/// Calcula ventas totales, costo total, ganancia neta y margen porcentual real
/// para un periodo determinado ('dia', 'semana' o 'mes').
#[tauri::command]
pub async fn obtener_reporte_ganancias(
    periodo: String,
    state: tauri::State<'_, AppState>,
) -> Result<serde_json::Value, String> {
    let filtro_fecha = match periodo.as_str() {
        "semana" => "date(v.fecha) >= date('now', '-6 days', 'localtime')",
        "mes"    => "strftime('%Y-%m', v.fecha) = strftime('%Y-%m', 'now', 'localtime')",
        _        => "date(v.fecha) = date('now', 'localtime')",
    };

    let sql = format!(
        "SELECT
            COALESCE(SUM(vd.cantidad * vd.precio_unitario), 0.0)                               AS ventas_totales,
            COALESCE(SUM(vd.cantidad * vd.precio_compra_historico), 0.0)                        AS costo_total,
            COALESCE(SUM((vd.precio_unitario - vd.precio_compra_historico) * vd.cantidad), 0.0) AS ganancia_neta,
            COUNT(DISTINCT v.id)                                                                AS num_ventas
         FROM venta_detalles vd
         JOIN ventas v ON v.id = vd.venta_id
         WHERE {};",
        filtro_fecha
    );

    let row = sqlx::query(sqlx::AssertSqlSafe(sql))
        .fetch_one(&state.db_pool)
        .await
        .map_err(|e| format!("Error al calcular reporte de ganancias: {}", e))?;

    let ventas_totales: f64 = row.try_get("ventas_totales").unwrap_or(0.0);
    let costo_total: f64    = row.try_get("costo_total").unwrap_or(0.0);
    let ganancia_neta: f64  = row.try_get("ganancia_neta").unwrap_or(0.0);
    let num_ventas: i64     = row.try_get("num_ventas").unwrap_or(0);

    let margen_porcentual: f64 = if ventas_totales > 0.0 {
        (ganancia_neta / ventas_totales) * 100.0
    } else {
        0.0
    };

    Ok(serde_json::json!({
        "ventas_totales":    ventas_totales,
        "costo_total":       costo_total,
        "ganancia_neta":     ganancia_neta,
        "margen_porcentual": margen_porcentual,
        "num_ventas":        num_ventas,
        "periodo":           periodo
    }))
}

/// Retorna el top N de productos con mayor ganancia neta real en el mes actual.
#[tauri::command]
pub async fn obtener_top_productos_ganancia(
    limite: i64,
    state: tauri::State<'_, AppState>,
) -> Result<Vec<serde_json::Value>, String> {
    let filas = sqlx::query(
        "SELECT
             p.nombre,
             p.codigo,
             COALESCE(SUM(vd.cantidad), 0)                                                              AS total_vendido,
             COALESCE(SUM(vd.cantidad * vd.precio_unitario), 0.0)                                       AS ingresos,
             COALESCE(SUM((vd.precio_unitario - vd.precio_compra_historico) * vd.cantidad), 0.0)        AS ganancia,
             CASE
                 WHEN COALESCE(SUM(vd.cantidad * vd.precio_unitario), 0.0) > 0
                 THEN (COALESCE(SUM((vd.precio_unitario - vd.precio_compra_historico) * vd.cantidad), 0.0)
                       / COALESCE(SUM(vd.cantidad * vd.precio_unitario), 0.0)) * 100.0
                 ELSE 0.0
             END AS margen_porcentual
         FROM productos p
         LEFT JOIN venta_detalles vd ON vd.producto_id = p.id
         LEFT JOIN ventas v ON v.id = vd.venta_id
             AND strftime('%Y-%m', v.fecha) = strftime('%Y-%m', 'now', 'localtime')
         GROUP BY p.id
         ORDER BY ganancia DESC
         LIMIT ?1;",
    )
    .bind(limite)
    .fetch_all(&state.db_pool)
    .await
    .map_err(|e| format!("Error al obtener top productos por ganancia: {}", e))?;

    let resultado: Vec<serde_json::Value> = filas
        .iter()
        .map(|row| {
            let nombre: String         = row.try_get("nombre").unwrap_or_default();
            let codigo: String         = row.try_get("codigo").unwrap_or_default();
            let total_vendido: i64     = row.try_get("total_vendido").unwrap_or(0);
            let ingresos: f64          = row.try_get("ingresos").unwrap_or(0.0);
            let ganancia: f64          = row.try_get("ganancia").unwrap_or(0.0);
            let margen_porcentual: f64 = row.try_get("margen_porcentual").unwrap_or(0.0);
            serde_json::json!({
                "nombre":            nombre,
                "codigo":            codigo,
                "total_vendido":     total_vendido,
                "ingresos":          ingresos,
                "ganancia":          ganancia,
                "margen_porcentual": margen_porcentual
            })
        })
        .collect();

    Ok(resultado)
}
