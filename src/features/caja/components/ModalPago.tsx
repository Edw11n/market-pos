import React, { useState, useEffect, useRef, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ItemVenta, VentaRegistrada } from "../types";

type MetodoPago = "efectivo" | "transferencia" | "mixto";

interface ModalPagoProps {
  isOpen: boolean;
  totalVenta: number;
  turnoId: number;
  listaItems: ItemVenta[];
  onVentaRegistrada: (resultado: VentaRegistrada) => void;
  onCerrar: () => void;
}

export function ModalPago({
  isOpen,
  totalVenta,
  turnoId,
  listaItems,
  onVentaRegistrada,
  onCerrar,
}: ModalPagoProps) {
  const [metodoPago, setMetodoPago] = useState<MetodoPago>("efectivo");
  const [montoPagado, setMontoPagado] = useState("");
  const [error, setError] = useState("");
  const [procesando, setProcesando] = useState(false);
  const montoInputRef = useRef<HTMLInputElement>(null);

  // Reset al abrir
  useEffect(() => {
    if (isOpen) {
      setMetodoPago("efectivo");
      setMontoPagado("");
      setError("");
      setProcesando(false);
      setTimeout(() => montoInputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Enfocar el input de monto cuando cambia el método
  useEffect(() => {
    if (isOpen && metodoPago !== "transferencia") {
      setTimeout(() => montoInputRef.current?.focus(), 30);
    }
  }, [metodoPago, isOpen]);

  const montoNumerico = parseFloat(montoPagado) || 0;
  const cambio =
    metodoPago === "transferencia"
      ? 0
      : montoNumerico - totalVenta;
  const montoEsValido =
    metodoPago === "transferencia" || montoNumerico >= totalVenta;

  const confirmarVenta = useCallback(async () => {
    if (!montoEsValido || procesando || listaItems.length === 0) return;
    setError("");
    setProcesando(true);

    const montoFinal =
      metodoPago === "transferencia" ? totalVenta : montoNumerico;

    const items = listaItems.map((item) => ({
      producto_id: item.producto.id,
      cantidad: item.cantidad,
      precio_unitario: item.producto.precio,
    }));

    try {
      const resultado = await invoke<VentaRegistrada>("registrar_venta_local", {
        input: {
          turno_id: turnoId,
          total: totalVenta,
          metodo_pago: metodoPago,
          monto_pagado: montoFinal,
          items,
        },
      });
      onVentaRegistrada(resultado);
    } catch (err) {
      setError(String(err));
      setProcesando(false);
    }
  }, [
    montoEsValido,
    procesando,
    listaItems,
    metodoPago,
    totalVenta,
    montoNumerico,
    turnoId,
    onVentaRegistrada,
  ]);

  // Teclas dentro del modal
  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      onCerrar();
      return;
    }
    if (e.key === "Enter" && montoEsValido && !procesando) {
      e.preventDefault();
      confirmarVenta();
      return;
    }
    // Shortcuts de método de pago (solo si no estamos en el input de monto)
    const target = e.target as HTMLElement;
    if (target.tagName === "INPUT") return;

    if (e.key === "e" || e.key === "E") setMetodoPago("efectivo");
    if (e.key === "t" || e.key === "T") setMetodoPago("transferencia");
    if (e.key === "m" || e.key === "M") setMetodoPago("mixto");
  }

  if (!isOpen) return null;

  const metodoBtnStyle = (m: MetodoPago): React.CSSProperties => ({
    flex: 1,
    padding: "10px 8px",
    background: metodoPago === m ? "#244263" : "#1e2124",
    color: metodoPago === m ? "#5294e2" : "#9ca1a8",
    border: metodoPago === m ? "1px solid #5294e2" : "1px solid #2a2d32",
    borderRadius: "6px",
    cursor: "pointer",
    fontSize: "13px",
    fontWeight: "600",
    transition: "all 0.15s",
    textAlign: "center",
  });

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.75)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCerrar();
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "480px",
          background: "#16181a",
          border: "1px solid #2a2d32",
          borderRadius: "12px",
          overflow: "hidden",
          boxShadow: "0 24px 64px rgba(0,0,0,0.6)",
        }}
        onKeyDown={handleKeyDown}
        tabIndex={-1}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "18px 24px",
            borderBottom: "1px solid #2a2d32",
            background: "#1a1c1e",
          }}
        >
          <span style={{ color: "#e1e4ea", fontSize: "16px", fontWeight: "600" }}>
            💳 Procesar Pago
          </span>
          <button
            onClick={onCerrar}
            style={{
              background: "transparent",
              border: "none",
              color: "#9ca1a8",
              cursor: "pointer",
              fontSize: "18px",
              lineHeight: 1,
              padding: "2px 4px",
            }}
            title="Cerrar [ESC]"
          >
            ✕
          </button>
        </div>

        {/* Contenido */}
        <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "20px" }}>
          {/* Total */}
          <div style={{ textAlign: "center" }}>
            <div style={{ color: "#9ca1a8", fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "6px" }}>
              Total a cobrar
            </div>
            <div style={{ color: "#2ecc71", fontSize: "32px", fontWeight: "700", letterSpacing: "-1px" }}>
              ${totalVenta.toLocaleString()}
            </div>
          </div>

          {/* Selector de método */}
          <div>
            <div style={{ color: "#9ca1a8", fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "10px" }}>
              Método de pago
            </div>
            <div style={{ display: "flex", gap: "8px" }}>
              <button style={metodoBtnStyle("efectivo")} onClick={() => setMetodoPago("efectivo")}>
                💵 Efectivo<br />
                <span style={{ fontSize: "10px", opacity: 0.7 }}>[E]</span>
              </button>
              <button style={metodoBtnStyle("transferencia")} onClick={() => setMetodoPago("transferencia")}>
                📲 Transfer.<br />
                <span style={{ fontSize: "10px", opacity: 0.7 }}>[T]</span>
              </button>
              <button style={metodoBtnStyle("mixto")} onClick={() => setMetodoPago("mixto")}>
                🔀 Mixto<br />
                <span style={{ fontSize: "10px", opacity: 0.7 }}>[M]</span>
              </button>
            </div>
          </div>

          {/* Input de monto — solo para efectivo y mixto */}
          {metodoPago !== "transferencia" && (
            <div>
              <label
                style={{
                  display: "block",
                  color: "#9ca1a8",
                  fontSize: "12px",
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  marginBottom: "8px",
                }}
              >
                Monto recibido ($)
              </label>
              <input
                ref={montoInputRef}
                type="number"
                value={montoPagado}
                onChange={(e) => setMontoPagado(e.target.value)}
                placeholder={totalVenta.toString()}
                min="0"
                step="0.01"
                style={{
                  width: "100%",
                  padding: "14px 16px",
                  background: "#1e2124",
                  border: "1px solid #2a2d32",
                  borderRadius: "8px",
                  color: "#e1e4ea",
                  fontSize: "20px",
                  fontWeight: "600",
                  outline: "none",
                  boxSizing: "border-box",
                  textAlign: "right",
                }}
                onFocus={(e) => (e.target.style.borderColor = "#5294e2")}
                onBlur={(e) => (e.target.style.borderColor = "#2a2d32")}
              />
            </div>
          )}

          {/* Previsualización del cambio */}
          {metodoPago !== "transferencia" && montoPagado !== "" && (
            <div
              style={{
                background: montoEsValido ? "#0d1f12" : "#1e1214",
                border: `1px solid ${montoEsValido ? "#2ecc71" : "#f04747"}`,
                borderRadius: "8px",
                padding: "14px 18px",
                textAlign: "center",
              }}
            >
              {montoEsValido ? (
                <>
                  <div style={{ color: "#9ca1a8", fontSize: "12px", marginBottom: "4px" }}>
                    Cambio a entregar
                  </div>
                  <div style={{ color: "#2ecc71", fontSize: "26px", fontWeight: "700" }}>
                    ${cambio.toLocaleString()}
                  </div>
                </>
              ) : (
                <div style={{ color: "#f04747", fontSize: "14px", fontWeight: "600" }}>
                  ⚠ Monto insuficiente — falta ${(totalVenta - montoNumerico).toLocaleString()}
                </div>
              )}
            </div>
          )}

          {/* Mensaje para transferencia */}
          {metodoPago === "transferencia" && (
            <div
              style={{
                background: "#0d1a2e",
                border: "1px solid #244263",
                borderRadius: "8px",
                padding: "14px 18px",
                textAlign: "center",
                color: "#5294e2",
                fontSize: "14px",
              }}
            >
              📲 Se registrará el total exacto como transferencia
            </div>
          )}

          {/* Error */}
          {error && (
            <div
              style={{
                background: "#1e1214",
                border: "1px solid #f04747",
                borderRadius: "6px",
                padding: "10px 14px",
                color: "#f04747",
                fontSize: "13px",
              }}
            >
              {error}
            </div>
          )}

          {/* Botón confirmar */}
          <button
            onClick={confirmarVenta}
            disabled={!montoEsValido || procesando}
            style={{
              padding: "14px",
              background:
                !montoEsValido || procesando ? "#1a2a1a" : "#1a4a2a",
              color:
                !montoEsValido || procesando ? "#4a6a4a" : "#2ecc71",
              border:
                !montoEsValido || procesando
                  ? "1px solid #1e3a1e"
                  : "1px solid #2ecc71",
              borderRadius: "8px",
              fontSize: "16px",
              fontWeight: "700",
              cursor: !montoEsValido || procesando ? "not-allowed" : "pointer",
              transition: "all 0.15s",
              letterSpacing: "0.02em",
            }}
          >
            {procesando ? "Procesando..." : "✓ Confirmar Venta [ENTER]"}
          </button>
        </div>
      </div>
    </div>
  );
}
