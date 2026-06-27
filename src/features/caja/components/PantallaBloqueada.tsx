import React, { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Turno } from "../types";
import { LuStore } from "react-icons/lu";

interface PantallaBloqueadaProps {
  onTurnoAbierto: (turno: Turno) => void;
}

export function PantallaBloqueada({ onTurnoAbierto }: PantallaBloqueadaProps) {
  const [usuarioNombre, setUsuarioNombre] = useState("");
  const [montoApertura, setMontoApertura] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const nombre = usuarioNombre.trim();
    if (!nombre) {
      setError("Ingresa el nombre del cajero.");
      return;
    }

    const monto = parseFloat(montoApertura) || 0;
    if (monto < 0) {
      setError("El monto de apertura no puede ser negativo.");
      return;
    }

    setCargando(true);
    try {
      const turno = await invoke<Turno>("abrir_turno", {
        input: { usuario_nombre: nombre, monto_apertura: monto },
      });
      onTurnoAbierto(turno);
    } catch (err) {
      setError(String(err));
    } finally {
      setCargando(false);
    }
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "100vh",
        background: "#121416",
        padding: "24px",
      }}
    >
      {/* Logo y título */}
      <div style={{ textAlign: "center", marginBottom: "36px" }}>
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: "72px",
            height: "72px",
            background: "#244263",
            borderRadius: "18px",
            marginBottom: "16px",
          }}
        >
          <LuStore size={36} color="#5294e2" />
        </div>
        <h1
          style={{
            color: "#e1e4ea",
            fontSize: "28px",
            fontWeight: "700",
            margin: "0 0 8px 0",
            letterSpacing: "-0.5px",
          }}
        >
          MarketPOS
        </h1>
        <p style={{ color: "#9ca1a8", fontSize: "15px", margin: 0 }}>
          Para comenzar, abra un turno de caja
        </p>
      </div>

      {/* Card del formulario */}
      <div
        style={{
          width: "100%",
          maxWidth: "420px",
          background: "#16181a",
          border: "1px solid #2a2d32",
          borderRadius: "12px",
          padding: "32px",
        }}
      >
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div>
            <label
              style={{
                display: "block",
                color: "#9ca1a8",
                fontSize: "12px",
                fontWeight: "600",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                marginBottom: "8px",
              }}
            >
              Nombre del cajero
            </label>
            <input
              type="text"
              value={usuarioNombre}
              onChange={(e) => setUsuarioNombre(e.target.value)}
              placeholder="Ej. María García"
              autoFocus
              style={{
                width: "100%",
                padding: "12px 14px",
                background: "#16181a",
                border: "1px solid #2a2d32",
                borderRadius: "6px",
                color: "#e1e4ea",
                fontSize: "15px",
                outline: "none",
                boxSizing: "border-box",
                transition: "border-color 0.2s",
              }}
              onFocus={(e) => (e.target.style.borderColor = "#5294e2")}
              onBlur={(e) => (e.target.style.borderColor = "#2a2d32")}
            />
          </div>

          <div>
            <label
              style={{
                display: "block",
                color: "#9ca1a8",
                fontSize: "12px",
                fontWeight: "600",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                marginBottom: "8px",
              }}
            >
              Monto de apertura ($)
            </label>
            <input
              type="number"
              value={montoApertura}
              onChange={(e) => setMontoApertura(e.target.value)}
              placeholder="0"
              min="0"
              step="0.01"
              style={{
                width: "100%",
                padding: "12px 14px",
                background: "#16181a",
                border: "1px solid #2a2d32",
                borderRadius: "6px",
                color: "#e1e4ea",
                fontSize: "15px",
                outline: "none",
                boxSizing: "border-box",
                transition: "border-color 0.2s",
              }}
              onFocus={(e) => (e.target.style.borderColor = "#5294e2")}
              onBlur={(e) => (e.target.style.borderColor = "#2a2d32")}
            />
          </div>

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

          <button
            type="submit"
            disabled={cargando}
            style={{
              padding: "13px",
              background: cargando ? "#1e2d3e" : "#244263",
              color: cargando ? "#9ca1a8" : "#e1e4ea",
              border: "none",
              borderRadius: "6px",
              fontSize: "15px",
              fontWeight: "600",
              cursor: cargando ? "not-allowed" : "pointer",
              transition: "background 0.2s",
              marginTop: "4px",
            }}
          >
            {cargando ? "Abriendo turno..." : "Abrir Turno y Comenzar"}
          </button>
        </form>
      </div>

      <p style={{ color: "#4a4f58", fontSize: "12px", marginTop: "32px" }}>
        MarketPOS — Sistema de Punto de Venta
      </p>
    </div>
  );
}
