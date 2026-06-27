#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod app_state;
mod db;
mod analiticas;
mod impresion;
mod kardex;
mod productos;
mod turnos;
mod ventas;

use app_state::AppState;

#[tokio::main]
async fn main() {
    let pool = db::inicializar_db().await;

    tauri::Builder::default()
        .manage(AppState { db_pool: pool })
        .invoke_handler(tauri::generate_handler![
            // ── Productos ──────────────────────────────────────────────────
            productos::commands::buscar_producto_local,
            productos::commands::buscar_productos_por_nombre,
            productos::commands::registrar_producto_local,
            // ── Ventas ─────────────────────────────────────────────────────
            ventas::commands::registrar_venta_local,
            ventas::commands::obtener_detalle_venta,
            // ── Turnos de caja ─────────────────────────────────────────────
            turnos::commands::verificar_turno_activo,
            turnos::commands::abrir_turno,
            turnos::commands::cerrar_turno,
            turnos::commands::registrar_movimiento_caja,
            turnos::commands::obtener_movimientos_turno,
            // ── Kardex ─────────────────────────────────────────────────────
            kardex::commands::obtener_kardex_producto,
            // ── Impresión ESC/POS ──────────────────────────────────────────
            impresion::commands::imprimir_ticket,
            // ── Analiticas ─────────────────────────────────────────────────
            analiticas::commands::obtener_resumen_diario,
            analiticas::commands::obtener_top_productos,
            analiticas::commands::obtener_alertas_stock,
            analiticas::commands::obtener_reporte_ganancias,
            analiticas::commands::obtener_top_productos_ganancia,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
