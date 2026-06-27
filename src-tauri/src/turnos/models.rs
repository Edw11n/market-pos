use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Serialize, Deserialize, FromRow, Clone)]
pub struct Turno {
    pub id: i64,
    pub usuario_nombre: String,
    pub fecha_apertura: String,
    pub fecha_cierre: Option<String>,
    pub monto_apertura: f64,
    pub monto_cierre_esperado: Option<f64>,
    pub monto_cierre_real: Option<f64>,
    pub diferencia: Option<f64>,
    pub estado: String,
}

#[derive(Deserialize)]
pub struct AbrirTurnoInput {
    pub usuario_nombre: String,
    pub monto_apertura: f64,
}

#[derive(Deserialize)]
pub struct MovimientoCajaInput {
    pub turno_id: i64,
    pub tipo: String,
    pub monto: f64,
    pub motivo: String,
}

#[derive(Serialize, Deserialize, FromRow, Clone)]
pub struct MovimientoCaja {
    pub id: i64,
    pub turno_id: i64,
    pub tipo: String,
    pub monto: f64,
    pub motivo: String,
    pub fecha: String,
}

#[derive(Deserialize)]
pub struct CerrarTurnoInput {
    pub turno_id: i64,
    pub monto_cierre_real: f64,
}

#[derive(Serialize)]
pub struct ResumenCierre {
    pub turno_id: i64,
    pub usuario_nombre: String,
    pub fecha_apertura: String,
    pub monto_apertura: f64,
    pub total_ventas_efectivo: f64,
    pub total_ventas_transferencia: f64,
    pub total_ventas_general: f64,
    pub total_entradas_caja: f64,
    pub total_salidas_caja: f64,
    pub monto_cierre_esperado: f64,
    pub monto_cierre_real: f64,
    pub diferencia: f64,
}
