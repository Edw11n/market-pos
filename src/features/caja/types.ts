export interface Producto {
  id: number;
  codigo: string;
  nombre: string;
  precio: number;
  precio_compra: number;
  stock: number;
}

export interface ItemVenta {
  producto: Producto;
  cantidad: number;
  total: number;
}

export interface Turno {
  id: number;
  usuario_nombre: string;
  fecha_apertura: string;
  fecha_cierre?: string;
  monto_apertura: number;
  monto_cierre_esperado?: number;
  monto_cierre_real?: number;
  diferencia?: number;
  estado: "abierto" | "cerrado";
}

export interface MovimientoCaja {
  id: number;
  turno_id: number;
  tipo: "entrada" | "salida";
  monto: number;
  motivo: string;
  fecha: string;
}

export interface ResumenCierre {
  turno_id: number;
  usuario_nombre: string;
  fecha_apertura: string;
  monto_apertura: number;
  total_ventas_efectivo: number;
  total_ventas_transferencia: number;
  total_ventas_general: number;
  total_entradas_caja: number;
  total_salidas_caja: number;
  monto_cierre_esperado: number;
  monto_cierre_real: number;
  diferencia: number;
}

export interface VentaRegistrada {
  venta_id: number;
  cambio_entregado: number;
  mensaje: string;
}

export interface DetalleVentaItem {
  nombre: string;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
}

export interface DetalleVenta {
  venta_id: number;
  fecha: string;
  total: number;
  metodo_pago: string;
  monto_pagado: number;
  cambio_entregado: number;
  items: DetalleVentaItem[];
}

export interface KardexEntry {
  id: number;
  producto_id: number;
  tipo_movimiento: string;
  cantidad: number;
  stock_anterior: number;
  stock_posterior: number;
  motivo?: string;
  referencia_id?: number;
  fecha: string;
}

export interface ResumenDiario {
  total_efectivo: number;
  total_transferencia: number;
  total_mixto: number;
  total_general: number;
  num_ventas: number;
}

export interface TopProducto {
  nombre: string;
  codigo: string;
  total_vendido: number;
  ingresos: number;
}

export interface ProductoAlerta {
  id: number;
  codigo: string;
  nombre: string;
  stock: number;
}

export interface ReporteGanancias {
  ventas_totales: number;
  costo_total: number;
  ganancia_neta: number;
  margen_porcentual: number;
  num_ventas: number;
  periodo: string;
}

export interface TopProductoGanancia {
  nombre: string;
  codigo: string;
  total_vendido: number;
  ingresos: number;
  ganancia: number;
  margen_porcentual: number;
}
