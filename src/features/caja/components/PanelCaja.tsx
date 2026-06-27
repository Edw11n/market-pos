import React, { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Turno, ResumenCierre, MovimientoCaja } from "../types";

interface PanelCajaProps {
  turno: Turno;
  onCerrarTurno: (resumen: ResumenCierre) => void;
}

type Vista = "info" | "movimiento" | "cierre" | "resumen";

export function PanelCaja({ turno, onCerrarTurno }: PanelCajaProps) {
  const [vistaActual, setVistaActual] = useState<Vista>("info");

  // Estado para movimiento
  const [movTipo, setMovTipo] = useState<"entrada" | "salida">("entrada");
  const [movMonto, setMovMonto] = useState("");
  const [movMotivo, setMovMotivo] = useState("");
  const [movError, setMovError] = useState("");
  const [movCargando, setMovCargando] = useState(false);
  const [movExito, setMovExito] = useState<MovimientoCaja | null>(null);

  // Estado para cierre
  const [montoReal, setMontoReal] = useState("");
  const [cierreError, setCierreError] = useState("");
  const [cierreCargando, setCierreCargando] = useState(false);
  const [resumenCierre, setResumenCierre] = useState<ResumenCierre | null>(null);

  async function registrarMovimiento() {
    setMovError("");
    const monto = parseFloat(movMonto);
    if (!monto || monto <= 0) {
      setMovError("El monto debe ser mayor a 0.");
      return;
    }
    if (!movMotivo.trim()) {
      setMovError("El motivo es obligatorio.");
      return;
    }
    setMovCargando(true);
    try {
      const mov = await invoke<MovimientoCaja>("registrar_movimiento_caja", {
        input: {
          turno_id: turno.id,
          tipo: movTipo,
          monto,
          motivo: movMotivo.trim(),
        },
      });
      setMovExito(mov);
      setMovMonto("");
      setMovMotivo("");
      setVistaActual("info");
    } catch (err) {
      setMovError(String(err));
    } finally {
      setMovCargando(false);
    }
  }

  async function cerrarTurno() {
    setCierreError("");
    const monto = parseFloat(montoReal);
    if (isNaN(monto) || monto < 0) {
      setCierreError("Ingresa un monto válido.");
      return;
    }
    setCierreCargando(true);
    try {
      const resumen = await invoke<ResumenCierre>("cerrar_turno", {
        input: { turno_id: turno.id, monto_cierre_real: monto },
      });
      setResumenCierre(resumen);
      setVistaActual("resumen");
    } catch (err) {
      setCierreError(String(err));
    } finally {
      setCierreCargando(false);
    }
  }

  function formatFecha(fecha: string) {
    try {
      return new Date(fecha).toLocaleString("es-CL", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return fecha;
    }
  }

  const panelBase: React.CSSProperties = {
    padding: "20px",
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    color: "#e1e4ea",
  };

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "10px 12px",
    background: "#1e2124",
    border: "1px solid #2a2d32",
    borderRadius: "6px",
    color: "#e1e4ea",
    fontSize: "14px",
    outline: "none",
    boxSizing: "border-box",
  };

  const btnPrimary: React.CSSProperties = {
    padding: "10px 14px",
    background: "#244263",
    color: "#5294e2",
    border: "1px solid #2a5a8a",
    borderRadius: "6px",
    cursor: "pointer",
    fontSize: "13px",
    fontWeight: "600",
    width: "100%",
  };

  const btnDanger: React.CSSProperties = {
    padding: "10px 14px",
    background: "#2a1414",
    color: "#f04747",
    border: "1px solid #5a2a2a",
    borderRadius: "6px",
    cursor: "pointer",
    fontSize: "13px",
    fontWeight: "600",
    width: "100%",
  };

  const labelStyle: React.CSSProperties = {
    color: "#9ca1a8",
    fontSize: "11px",
    textTransform: "uppercase",
    letterSpacing: "0.05em",
    marginBottom: "4px",
  };

  // ── Vista: Info principal ──────────────────────────────────────────────────
  if (vistaActual === "info") {
    return (
      <div style={panelBase}>
        <div style={{ borderBottom: "1px solid #2a2d32", paddingBottom: "14px" }}>
          <div style={labelStyle}>Cajero</div>
          <div style={{ fontSize: "15px", fontWeight: "600" }}>{turno.usuario_nombre}</div>
        </div>

        <div>
          <div style={labelStyle}>Apertura</div>
          <div style={{ fontSize: "13px", color: "#9ca1a8" }}>{formatFecha(turno.fecha_apertura)}</div>
        </div>

        <div>
          <div style={labelStyle}>Monto apertura</div>
          <div style={{ fontSize: "16px", fontWeight: "700", color: "#2ecc71" }}>
            ${turno.monto_apertura.toLocaleString()}
          </div>
        </div>

        {movExito && (
          <div
            style={{
              background: "#0d1f12",
              border: "1px solid #2ecc71",
              borderRadius: "6px",
              padding: "8px 12px",
              fontSize: "12px",
              color: "#2ecc71",
            }}
          >
            ✓ Movimiento registrado: {movExito.tipo} ${movExito.monto.toLocaleString()}
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "4px" }}>
          <button
            style={btnPrimary}
            onClick={() => { setMovExito(null); setMovError(""); setVistaActual("movimiento"); }}
          >
            + Registrar Movimiento
          </button>
          <button
            style={btnDanger}
            onClick={() => { setCierreError(""); setMontoReal(""); setVistaActual("cierre"); }}
          >
            🔒 Cerrar Turno
          </button>
        </div>
      </div>
    );
  }

  // ── Vista: Registrar movimiento ────────────────────────────────────────────
  if (vistaActual === "movimiento") {
    return (
      <div style={panelBase}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <button
            onClick={() => setVistaActual("info")}
            style={{ background: "transparent", border: "none", color: "#9ca1a8", cursor: "pointer", fontSize: "18px" }}
          >
            ←
          </button>
          <span style={{ fontWeight: "600", fontSize: "14px" }}>Registrar Movimiento</span>
        </div>

        {/* Tipo */}
        <div>
          <div style={labelStyle}>Tipo</div>
          <div style={{ display: "flex", gap: "8px" }}>
            {(["entrada", "salida"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setMovTipo(t)}
                style={{
                  flex: 1,
                  padding: "9px",
                  background: movTipo === t ? (t === "entrada" ? "#0d1f12" : "#1e1214") : "#1e2124",
                  color: movTipo === t ? (t === "entrada" ? "#2ecc71" : "#f04747") : "#9ca1a8",
                  border: `1px solid ${movTipo === t ? (t === "entrada" ? "#2ecc71" : "#f04747") : "#2a2d32"}`,
                  borderRadius: "6px",
                  cursor: "pointer",
                  fontSize: "13px",
                  fontWeight: "600",
                  textTransform: "capitalize",
                }}
              >
                {t === "entrada" ? "▲ Entrada" : "▼ Salida"}
              </button>
            ))}
          </div>
        </div>

        {/* Monto */}
        <div>
          <div style={labelStyle}>Monto ($)</div>
          <input
            type="number"
            value={movMonto}
            onChange={(e) => setMovMonto(e.target.value)}
            placeholder="0"
            min="0"
            step="0.01"
            style={inputStyle}
          />
        </div>

        {/* Motivo */}
        <div>
          <div style={labelStyle}>Motivo</div>
          <input
            type="text"
            value={movMotivo}
            onChange={(e) => setMovMotivo(e.target.value)}
            placeholder="Ej. Pago de proveedor"
            style={inputStyle}
          />
        </div>

        {movError && (
          <div style={{ color: "#f04747", fontSize: "12px", background: "#1e1214", padding: "8px 10px", borderRadius: "5px", border: "1px solid #5a2a2a" }}>
            {movError}
          </div>
        )}

        <button
          onClick={registrarMovimiento}
          disabled={movCargando}
          style={{ ...btnPrimary, opacity: movCargando ? 0.6 : 1 }}
        >
          {movCargando ? "Registrando..." : "Confirmar Movimiento"}
        </button>
      </div>
    );
  }

  // ── Vista: Cierre de turno ─────────────────────────────────────────────────
  if (vistaActual === "cierre") {
    return (
      <div style={panelBase}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <button
            onClick={() => setVistaActual("info")}
            style={{ background: "transparent", border: "none", color: "#9ca1a8", cursor: "pointer", fontSize: "18px" }}
          >
            ←
          </button>
          <span style={{ fontWeight: "600", fontSize: "14px" }}>Cerrar Turno</span>
        </div>

        <p style={{ color: "#9ca1a8", fontSize: "13px", margin: 0 }}>
          Ingresa el monto físico que tienes en caja al momento del cierre.
        </p>

        <div>
          <div style={labelStyle}>Monto real en caja ($)</div>
          <input
            type="number"
            value={montoReal}
            onChange={(e) => setMontoReal(e.target.value)}
            placeholder="0"
            min="0"
            step="0.01"
            autoFocus
            style={{ ...inputStyle, fontSize: "18px", fontWeight: "600" }}
          />
        </div>

        {cierreError && (
          <div style={{ color: "#f04747", fontSize: "12px", background: "#1e1214", padding: "8px 10px", borderRadius: "5px", border: "1px solid #5a2a2a" }}>
            {cierreError}
          </div>
        )}

        <button
          onClick={cerrarTurno}
          disabled={cierreCargando}
          style={{ ...btnDanger, opacity: cierreCargando ? 0.6 : 1 }}
        >
          {cierreCargando ? "Cerrando turno..." : "Confirmar Cierre de Turno"}
        </button>
      </div>
    );
  }

  // ── Vista: Resumen de cierre ───────────────────────────────────────────────
  if (vistaActual === "resumen" && resumenCierre) {
    const diferencia = resumenCierre.diferencia;
    const diferenciaColor = diferencia >= 0 ? "#2ecc71" : "#f04747";
    const diferenciaLabel = diferencia >= 0 ? "Sobrante" : "Faltante";

    const filaResumen = (label: string, valor: string, colorVal?: string) => (
      <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid #2a2d32" }}>
        <span style={{ color: "#9ca1a8", fontSize: "13px" }}>{label}</span>
        <span style={{ color: colorVal ?? "#e1e4ea", fontSize: "13px", fontWeight: "600" }}>{valor}</span>
      </div>
    );

    return (
      <div style={panelBase}>
        <div style={{ fontWeight: "700", fontSize: "15px", color: "#e1e4ea", borderBottom: "1px solid #2a2d32", paddingBottom: "10px" }}>
          📊 Resumen de Cierre
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
          {filaResumen("Cajero", resumenCierre.usuario_nombre)}
          {filaResumen("Apertura", formatFecha(resumenCierre.fecha_apertura))}
          {filaResumen("Monto apertura", `$${resumenCierre.monto_apertura.toLocaleString()}`)}
          {filaResumen("Ventas efectivo", `$${resumenCierre.total_ventas_efectivo.toLocaleString()}`, "#2ecc71")}
          {filaResumen("Ventas transferencia", `$${resumenCierre.total_ventas_transferencia.toLocaleString()}`, "#5294e2")}
          {filaResumen("Total ventas", `$${resumenCierre.total_ventas_general.toLocaleString()}`, "#e1e4ea")}
          {filaResumen("Entradas caja", `+$${resumenCierre.total_entradas_caja.toLocaleString()}`, "#2ecc71")}
          {filaResumen("Salidas caja", `-$${resumenCierre.total_salidas_caja.toLocaleString()}`, "#f04747")}
          {filaResumen("Cierre esperado", `$${resumenCierre.monto_cierre_esperado.toLocaleString()}`)}
          {filaResumen("Cierre real", `$${resumenCierre.monto_cierre_real.toLocaleString()}`)}
        </div>

        {/* Diferencia */}
        <div
          style={{
            background: diferencia >= 0 ? "#0d1f12" : "#1e1214",
            border: `1px solid ${diferenciaColor}`,
            borderRadius: "8px",
            padding: "12px 16px",
            textAlign: "center",
          }}
        >
          <div style={{ color: "#9ca1a8", fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "4px" }}>
            {diferenciaLabel}
          </div>
          <div style={{ color: diferenciaColor, fontSize: "22px", fontWeight: "700" }}>
            {diferencia >= 0 ? "+" : ""}${diferencia.toLocaleString()}
          </div>
        </div>

        <button
          onClick={() => onCerrarTurno(resumenCierre)}
          style={{
            padding: "11px",
            background: "#244263",
            color: "#5294e2",
            border: "1px solid #2a5a8a",
            borderRadius: "6px",
            cursor: "pointer",
            fontSize: "14px",
            fontWeight: "600",
          }}
        >
          Finalizar y Salir del Turno
        </button>
      </div>
    );
  }

  return null;
}
