use serde::{Deserialize, Serialize};
use sqlx::FromRow;

/// Representa un producto tal como se devuelve al frontend.
#[derive(Serialize, Deserialize, FromRow, Clone)]
pub struct Producto {
    pub id: i32,
    pub codigo: String,
    pub nombre: String,
    /// Precio de venta al publico (columna `precio` en BD).
    pub precio: f64,
    /// Precio de compra / costo (columna `precio_compra` en BD).
    pub precio_compra: f64,
    pub stock: i32,
}

/// Input recibido del formulario de registro / reposicion de stock.
#[derive(Deserialize)]
pub struct RegistrarProductoInput {
    pub codigo: String,
    pub nombre: String,
    /// Costo de la nueva tanda. Se sobreescribe `precio_compra` en BD.
    pub precio_compra: f64,
    /// Precio de venta. Se sobreescribe `precio` en BD.
    pub precio_venta: f64,
    pub stock: i32,
}
