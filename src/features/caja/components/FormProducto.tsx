import React, { useState, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Loader, CheckCircle, Plus, Info, AlertTriangle } from "lucide-react";
import { Producto } from "../types";
import { fmtCOPSimbolo, fmtPct } from "../../../utils/formato";

interface FormProductoProps {
  onProductoGuardado?: () => void;
}

export function FormProducto({ onProductoGuardado }: FormProductoProps) {
  const [codigo, setCodigo] = useState("");
  const [nombre, setNombre] = useState("");
  const [precioCompra, setPrecioCompra] = useState("");
  const [precioVenta, setPrecioVenta] = useState("");
  const [stock, setStock] = useState("0");
  const [mensaje, setMensaje] = useState("");
  const [esError, setEsError] = useState(false);
  const [modo, setModo] = useState<null | "nuevo" | "actualizar">(null);
  const [buscando, setBuscando] = useState(false);
  const [ultimoCosto, setUltimoCosto] = useState<number | null>(null);

  const nombreRef = useRef<HTMLInputElement>(null);
  const stockRef = useRef<HTMLInputElement>(null);

  // ── Cálculo de margen en tiempo real ────────────────────────────────────
  const precioCompraNum = parseFloat(precioCompra) || 0;
  const precioVentaNum = parseFloat(precioVenta) || 0;
  const margen =
    precioVentaNum > 0
      ? ((precioVentaNum - precioCompraNum) / precioVentaNum) * 100
      : 0;
  const margenValido = precioCompraNum > 0 && precioVentaNum > 0;
  const margenBajo = margenValido && margen < 15;
  const margenColor = !margenValido
    ? "#9ca1a8"
    : margenBajo
      ? "#f0a047"
      : "#2ecc71";

  // ── Búsqueda al presionar Enter en el campo código ──────────────────────
  function manejarTeclaEnCodigo(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      buscarProductoPorCodigo(codigo);
    }
  }

  async function buscarProductoPorCodigo(codigoABuscar: string) {
    if (!codigoABuscar.trim()) return;

    setBuscando(true);
    setMensaje("");
    setEsError(false);

    try {
      const producto = await invoke<Producto>("buscar_producto_local", {
        codigo: codigoABuscar.trim(),
      });

      setNombre(producto.nombre);
      setPrecioVenta(String(producto.precio));
      setPrecioCompra(String(producto.precio_compra));
      setUltimoCosto(producto.precio_compra);
      setStock("0");
      setModo("actualizar");

      setTimeout(() => stockRef.current?.focus(), 50);
    } catch {
      setNombre("");
      setPrecioVenta("");
      setPrecioCompra("");
      setUltimoCosto(null);
      setStock("0");
      setModo("nuevo");

      setTimeout(() => nombreRef.current?.focus(), 50);
    } finally {
      setBuscando(false);
    }
  }

  function manejarCambioCodigo(e: React.ChangeEvent<HTMLInputElement>) {
    setCodigo(e.target.value);
    if (modo !== null) {
      setModo(null);
      setNombre("");
      setPrecioVenta("");
      setPrecioCompra("");
      setUltimoCosto(null);
      setStock("0");
      setMensaje("");
    }
  }

  async function manejarEnvio(e: React.FormEvent) {
    e.preventDefault();
    setMensaje("");
    setEsError(false);

    if (!codigo.trim() || !nombre.trim() || !precioVenta.trim()) {
      setMensaje("Código, nombre y precio de venta son obligatorios.");
      setEsError(true);
      return;
    }

    try {
      const respuesta = await invoke<string>("registrar_producto_local", {
        producto: {
          codigo: codigo.trim(),
          nombre: nombre.trim(),
          precio_compra: parseFloat(precioCompra) || 0,
          precio_venta: parseFloat(precioVenta),
          stock: parseInt(stock) || 0,
        },
      });

      setMensaje(respuesta);
      setCodigo("");
      setNombre("");
      setPrecioCompra("");
      setPrecioVenta("");
      setStock("0");
      setModo(null);
      setUltimoCosto(null);

      if (onProductoGuardado) onProductoGuardado();
    } catch (err) {
      setMensaje(String(err));
      setEsError(true);
    }
  }

  const esActualizacion = modo === "actualizar";
  const esNuevo = modo === "nuevo";

  return (
    <form
      onSubmit={manejarEnvio}
      style={{
        background: "#16181a",
        padding: "24px",
        borderRadius: "10px",
        border: "1px solid #2a2d32",
        display: "flex",
        flexDirection: "column",
        gap: "18px",
      }}
    >
      {/* ── Header dinámico ─────────────────────────────────────────────── */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <h3
          style={{
            margin: 0,
            fontSize: "16px",
            fontWeight: 600,
            color: "#e1e4ea",
          }}
        >
          {esActualizacion ? "Actualizar Producto" : "Registrar Nuevo Artículo"}
        </h3>

        {esActualizacion && (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
              fontSize: "11px",
              fontWeight: 600,
              padding: "3px 10px",
              borderRadius: "12px",
              background: "#14251c",
              color: "#2ecc71",
              border: "1px solid #1b4228",
              letterSpacing: "0.4px",
            }}
          >
            <CheckCircle size={10} />
            Encontrado
          </span>
        )}
        {esNuevo && (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
              fontSize: "11px",
              fontWeight: 600,
              padding: "3px 10px",
              borderRadius: "12px",
              background: "#1e1a0f",
              color: "#f0a047",
              border: "1px solid #3d3010",
              letterSpacing: "0.4px",
            }}
          >
            <Plus size={10} />
            Nuevo
          </span>
        )}
      </div>

      {/* ── Mensaje de respuesta ─────────────────────────────────────────── */}
      {mensaje && (
        <div
          style={{
            padding: "10px 12px",
            borderRadius: "6px",
            fontSize: "13px",
            background: esError ? "#251717" : "#14251c",
            color: esError ? "#f04747" : "#2ecc71",
            border: `1px solid ${esError ? "#421b1b" : "#1b4228"}`,
          }}
        >
          {mensaje}
        </div>
      )}

      {/* ── Campo: Código de barras ──────────────────────────────────────── */}
      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        <label style={labelStyle}>
          Código de Barras
          <span
            style={{ color: "#4e5257", fontWeight: 400, marginLeft: "8px" }}
          >
            — Presione Enter para buscar
          </span>
        </label>
        <div style={{ position: "relative" }}>
          <input
            type="text"
            value={codigo}
            onChange={manejarCambioCodigo}
            onKeyDown={manejarTeclaEnCodigo}
            placeholder="Escanee o escriba el código..."
            disabled={buscando}
            autoFocus
            style={{
              ...inputBase,
              width: "100%",
              boxSizing: "border-box",
              paddingRight: buscando ? "40px" : undefined,
            }}
          />
          {buscando && (
            <span
              style={{
                position: "absolute",
                right: "12px",
                top: "50%",
                transform: "translateY(-50%)",
              }}
            >
              <Loader
                size={14}
                color="#4e5257"
                style={{ animation: "spin 1s linear infinite" }}
              />
            </span>
          )}
        </div>
      </div>

      {/* ── Campo: Nombre ────────────────────────────────────────────────── */}
      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        <label style={labelStyle}>
          Nombre del Producto
          {esActualizacion && (
            <span
              style={{ color: "#2ecc71", marginLeft: "6px", fontWeight: 400 }}
            >
              — auto-completado
            </span>
          )}
        </label>
        <input
          ref={nombreRef}
          type="text"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          placeholder="Ej. Gaseosa Coca-Cola 1.5L"
          style={esActualizacion ? inputRelleno : inputBase}
        />
      </div>

      {/* ── Pill: último costo (solo en modo actualizar) ─────────────────── */}
      {esActualizacion && ultimoCosto !== null && (
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "5px 10px",
            background: "#1e1a0f",
            border: "1px solid #3d3010",
            borderRadius: "6px",
            alignSelf: "flex-start",
          }}
        >
          <Info size={12} color="#f0a047" />
          <span style={{ color: "#f0a047", fontSize: "12px", fontWeight: 500 }}>
            Último costo registrado: {fmtCOPSimbolo(ultimoCosto)}
          </span>
        </div>
      )}

      {/* ── Fila: Precio Compra + Precio Venta ──────────────────────────── */}
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        <div style={{ display: "flex", gap: "16px" }}>
          {/* Precio Compra */}
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              gap: "6px",
            }}
          >
            <label style={labelStyle}>Precio Compra ($)</label>
            <input
              type="number"
              value={precioCompra}
              onChange={(e) => setPrecioCompra(e.target.value)}
              placeholder="0"
              step="any"
              min="0"
              style={inputBase}
            />
          </div>

          {/* Precio Venta */}
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              gap: "6px",
            }}
          >
            <label style={labelStyle}>
              Precio Venta ($)
              {esActualizacion && (
                <span
                  style={{
                    color: "#2ecc71",
                    marginLeft: "6px",
                    fontWeight: 400,
                  }}
                >
                  — auto-completado
                </span>
              )}
            </label>
            <input
              type="number"
              value={precioVenta}
              onChange={(e) => setPrecioVenta(e.target.value)}
              placeholder="0"
              step="any"
              min="0"
              style={esActualizacion ? inputRelleno : inputBase}
            />
          </div>
        </div>

        {/* Barra de margen */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            padding: "8px 12px",
            background: "#121416",
            border: "1px solid #2a2d32",
            borderRadius: "6px",
          }}
        >
          <span style={{ color: "#9ca1a8", fontSize: "12px" }}>Margen:</span>
          <span
            style={{
              color: margenColor,
              fontSize: "13px",
              fontWeight: "700",
              background: margenValido
                ? margenBajo
                  ? "rgba(240,160,71,0.12)"
                  : "rgba(46,204,113,0.12)"
                : "transparent",
              padding: margenValido ? "2px 8px" : "0",
              borderRadius: "4px",
            }}
          >
            {margenValido ? fmtPct(margen) : "—"}
          </span>
        </div>

        {/* Advertencia de margen bajo */}
        {margenBajo && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              color: "#f0a047",
              fontSize: "12px",
            }}
          >
            <AlertTriangle size={13} />
            Margen por debajo del 15% recomendado
          </div>
        )}
      </div>

      {/* ── Campo: Stock ─────────────────────────────────────────────────── */}
      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        <label style={labelStyle}>
          {esActualizacion ? "Unidades a Añadir" : "Stock Inicial"}
        </label>
        <input
          ref={stockRef}
          type="number"
          value={stock}
          onChange={(e) => setStock(e.target.value)}
          placeholder="Cantidad"
          min="0"
          style={inputBase}
        />
      </div>

      {/* ── Botón de envío dinámico ──────────────────────────────────────── */}
      <button
        type="submit"
        style={{
          padding: "12px",
          borderRadius: "7px",
          cursor: "pointer",
          fontWeight: "600",
          fontSize: "14px",
          marginTop: "4px",
          transition: "opacity 0.2s",
          background: esActualizacion ? "transparent" : "#244263",
          color: esActualizacion ? "#2ecc71" : "#e1e4ea",
          border: esActualizacion ? "1px solid #2ecc71" : "none",
        }}
      >
        {esActualizacion ? "Actualizar Stock y Precios" : "Guardar en Almacén"}
      </button>
    </form>
  );
}

// ── Estilos base reutilizables ────────────────────────────────────────────────
const labelStyle: React.CSSProperties = {
  fontSize: "12px",
  color: "#9ca1a8",
  fontWeight: 500,
};

const inputBase: React.CSSProperties = {
  padding: "10px 12px",
  background: "#121416",
  border: "1px solid #2a2d32",
  borderRadius: "6px",
  color: "#e1e4ea",
  fontSize: "14px",
  outline: "none",
  width: "100%",
  boxSizing: "border-box",
};

const inputRelleno: React.CSSProperties = {
  ...inputBase,
  background: "#0f1e15",
  borderColor: "#1b4228",
  color: "#a8d5b5",
};
