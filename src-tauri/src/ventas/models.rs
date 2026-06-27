use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Deserialize)]
pub struct RegistrarItemVentaInput {
    pub producto_id: i32,
    pub cantidad: i32,
    pub precio_unitario: f64,
}

#[derive(Deserialize)]
pub struct RegistrarVentaInput {
    pub turno_id: i64,
    /// Total enviado por el frontend. El backend lo ignora y recalcula
    /// el total real a partir de los ítems para garantizar consistencia.
    #[allow(dead_code)]
    pub total: f64,
    pub metodo_pago: String,
    pub monto_pagado: f64,
    pub items: Vec<RegistrarItemVentaInput>,
}

#[derive(Serialize)]
pub struct VentaRegistrada {
    pub venta_id: i64,
    pub cambio_entregado: f64,
    pub mensaje: String,
}

#[derive(Serialize, FromRow)]
pub struct DetalleVentaItem {
    pub nombre: String,
    pub cantidad: i32,
    pub precio_unitario: f64,
    pub subtotal: f64,
}

#[derive(Serialize)]
pub struct DetalleVenta {
    pub venta_id: i64,
    pub fecha: String,
    pub total: f64,
    pub metodo_pago: String,
    pub monto_pagado: f64,
    pub cambio_entregado: f64,
    pub items: Vec<DetalleVentaItem>,
}
