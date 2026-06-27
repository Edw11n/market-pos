use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Serialize, FromRow)]
pub struct KardexEntry {
    pub id: i64,
    pub producto_id: i32,
    pub tipo_movimiento: String,
    pub cantidad: i32,
    pub stock_anterior: i32,
    pub stock_posterior: i32,
    pub motivo: Option<String>,
    pub referencia_id: Option<i64>,
    pub fecha: String,
}

#[derive(Deserialize)]
pub struct InsertarKardexInput {
    pub producto_id: i32,
    pub tipo_movimiento: String,
    pub cantidad: i32,
    pub stock_anterior: i32,
    pub stock_posterior: i32,
    pub motivo: Option<String>,
    pub referencia_id: Option<i64>,
}
