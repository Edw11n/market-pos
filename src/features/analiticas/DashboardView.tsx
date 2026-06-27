import React, { useState, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  DollarSign,
  TrendingUp,
  ShoppingCart,
  RefreshCw,
  Package,
  AlertTriangle,
  BarChart2,
  Loader,
  CheckCircle,
} from "lucide-react";
import {
  ResumenDiario,
  ProductoAlerta,
  ReporteGanancias,
  TopProductoGanancia,
} from "../caja/types";
import { fmtCOPSimbolo, fmtPct } from "../../utils/formato";

interface DashboardData {
  resumen: ResumenDiario;
  reporte: ReporteGanancias;
  topGanancia: TopProductoGanancia[];
  alertas: ProductoAlerta[];
}

// ── StatCard auxiliar ────────────────────────────────────────────────────────
interface StatCardProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  valueColor: string;
}

function StatCard({ icon, label, value, valueColor }: StatCardProps) {
  return (
    <div
      style={{
        background: "#16181a",
        border: "1px solid #2a2d32",
        borderRadius: "10px",
        padding: "18px 20px",
        display: "flex",
        flexDirection: "column",
        gap: "10px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
        {icon}
        <span
          style={{
            color: "#9ca1a8",
            fontSize: "11px",
            fontWeight: 500,
            textTransform: "uppercase",
            letterSpacing: "0.05em",
          }}
        >
          {label}
        </span>
      </div>
      <div
        style={{
          color: valueColor,
          fontSize: "22px",
          fontWeight: "700",
          letterSpacing: "-0.5px",
        }}
      >
        {value}
      </div>
    </div>
  );
}

// ── Componente principal ─────────────────────────────────────────────────────
export function DashboardView() {
  const [datos, setDatos] = useState<DashboardData | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [periodoGanancia, setPeriodoGanancia] = useState<
    "dia" | "semana" | "mes"
  >("dia");

  const cargarDatos = useCallback(async () => {
    setCargando(true);
    setError("");
    try {
      const [resumen, reporte, topGanancia, alertas] = await Promise.all([
        invoke<ResumenDiario>("obtener_resumen_diario"),
        invoke<ReporteGanancias>("obtener_reporte_ganancias", {
          periodo: periodoGanancia,
        }),
        invoke<TopProductoGanancia[]>("obtener_top_productos_ganancia", {
          limite: 5,
        }),
        invoke<ProductoAlerta[]>("obtener_alertas_stock", { stockMinimo: 5 }),
      ]);
      setDatos({ resumen, reporte, topGanancia, alertas });
    } catch (err) {
      setError(String(err));
    } finally {
      setCargando(false);
    }
  }, [periodoGanancia]);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  // Recargar solo el reporte cuando cambia el período (si ya hay datos)
  useEffect(() => {
    if (!datos) return;
    invoke<ReporteGanancias>("obtener_reporte_ganancias", {
      periodo: periodoGanancia,
    })
      .then((reporte) =>
        setDatos((prev) => (prev ? { ...prev, reporte } : prev)),
      )
      .catch((err) => setError(String(err)));
  }, [periodoGanancia]);

  if (cargando) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: "300px",
          color: "#9ca1a8",
          fontSize: "14px",
          gap: "10px",
        }}
      >
        <Loader size={18} style={{ animation: "spin 1s linear infinite" }} />
        Cargando datos del dashboard...
      </div>
    );
  }

  if (error) {
    return (
      <div
        style={{
          margin: "24px",
          background: "#1e1214",
          border: "1px solid #f04747",
          borderRadius: "8px",
          padding: "20px",
          color: "#f04747",
          fontSize: "14px",
        }}
      >
        <strong>Error al cargar datos:</strong> {error}
        <br />
        <button
          onClick={cargarDatos}
          style={{
            marginTop: "12px",
            padding: "8px 16px",
            background: "#244263",
            color: "#5294e2",
            border: "1px solid #2a5a8a",
            borderRadius: "6px",
            cursor: "pointer",
            fontSize: "13px",
          }}
        >
          Reintentar
        </button>
      </div>
    );
  }

  if (!datos) return null;

  const { resumen, reporte, topGanancia, alertas } = datos;

  // Color del margen
  const margenColor =
    reporte.margen_porcentual >= 20
      ? "#2ecc71"
      : reporte.margen_porcentual >= 10
        ? "#f0a047"
        : "#f04747";

  return (
    <div
      style={{
        padding: "24px",
        display: "flex",
        flexDirection: "column",
        gap: "24px",
        overflowY: "auto",
        flex: 1,
      }}
    >
      {/* ── HEADER ────────────────────────────────────────────────────────── */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div>
          <h2
            style={{
              color: "#e1e4ea",
              fontSize: "20px",
              fontWeight: "700",
              margin: 0,
            }}
          >
            Dashboard Financiero
          </h2>
          <p
            style={{ color: "#9ca1a8", fontSize: "13px", margin: "4px 0 0 0" }}
          >
            Resumen de ventas y ganancias
          </p>
        </div>
        <button
          onClick={cargarDatos}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            padding: "9px 14px",
            background: "#1e2124",
            color: "#9ca1a8",
            border: "1px solid #2a2d32",
            borderRadius: "6px",
            cursor: "pointer",
            fontSize: "13px",
            fontWeight: "500",
          }}
        >
          <RefreshCw size={14} />
          Actualizar
        </button>
      </div>

      {/* ── SECCIÓN 1: Resumen del día (4 StatCards) ──────────────────────── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: "14px",
        }}
      >
        <StatCard
          icon={<DollarSign size={20} color="#2ecc71" />}
          label="Ventas Hoy"
          value={fmtCOPSimbolo(resumen.total_general)}
          valueColor="#2ecc71"
        />
        <StatCard
          icon={<ShoppingCart size={20} color="#5294e2" />}
          label="Transacciones"
          value={resumen.num_ventas.toString()}
          valueColor="#e1e4ea"
        />
        <StatCard
          icon={<DollarSign size={20} color="#2ecc71" />}
          label="Efectivo"
          value={fmtCOPSimbolo(resumen.total_efectivo)}
          valueColor="#2ecc71"
        />
        <StatCard
          icon={<TrendingUp size={20} color="#5294e2" />}
          label="Transferencias"
          value={fmtCOPSimbolo(resumen.total_transferencia)}
          valueColor="#5294e2"
        />
      </div>

      {/* ── SECCIÓN 2: Análisis de Ganancias ─────────────────────────────── */}
      <div
        style={{
          background: "#16181a",
          border: "1px solid #2a2d32",
          borderRadius: "10px",
          padding: "20px 24px",
          display: "flex",
          flexDirection: "column",
          gap: "20px",
        }}
      >
        {/* Header de la card con selector de período */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <BarChart2 size={16} color="#5294e2" />
            <span
              style={{
                color: "#e1e4ea",
                fontSize: "15px",
                fontWeight: "600",
              }}
            >
              Análisis de Ganancias
            </span>
          </div>

          {/* Tabs de período */}
          <div
            style={{
              display: "flex",
              background: "#121416",
              border: "1px solid #2a2d32",
              borderRadius: "7px",
              padding: "3px",
              gap: "2px",
            }}
          >
            {(["dia", "semana", "mes"] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPeriodoGanancia(p)}
                style={{
                  padding: "5px 14px",
                  borderRadius: "5px",
                  border: "none",
                  background: periodoGanancia === p ? "#244263" : "transparent",
                  color: periodoGanancia === p ? "#5294e2" : "#9ca1a8",
                  cursor: "pointer",
                  fontSize: "12px",
                  fontWeight: periodoGanancia === p ? "600" : "400",
                  transition: "all 0.15s",
                }}
              >
                {p === "dia" ? "Hoy" : p === "semana" ? "Semana" : "Mes"}
              </button>
            ))}
          </div>
        </div>

        {/* Ganancia neta prominente */}
        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <div
            style={{
              color: "#2ecc71",
              fontSize: "36px",
              fontWeight: "700",
              letterSpacing: "-1px",
            }}
          >
            {fmtCOPSimbolo(reporte.ganancia_neta)}
          </div>
          <div style={{ color: "#9ca1a8", fontSize: "13px" }}>
            Ganancia Neta Real
          </div>
        </div>

        {/* Mini-cards de desglose */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: "12px",
          }}
        >
          {/* Ventas Totales */}
          <div
            style={{
              background: "#121416",
              border: "1px solid #2a2d32",
              borderRadius: "8px",
              padding: "14px 16px",
            }}
          >
            <div
              style={{
                color: "#9ca1a8",
                fontSize: "11px",
                fontWeight: 500,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                marginBottom: "6px",
              }}
            >
              Ventas Totales
            </div>
            <div
              style={{
                color: "#e1e4ea",
                fontSize: "16px",
                fontWeight: "600",
              }}
            >
              {fmtCOPSimbolo(reporte.ventas_totales)}
            </div>
          </div>

          {/* Costo Total */}
          <div
            style={{
              background: "#121416",
              border: "1px solid #2a2d32",
              borderRadius: "8px",
              padding: "14px 16px",
            }}
          >
            <div
              style={{
                color: "#9ca1a8",
                fontSize: "11px",
                fontWeight: 500,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                marginBottom: "6px",
              }}
            >
              Costo Total
            </div>
            <div
              style={{
                color: "#f0a047",
                fontSize: "16px",
                fontWeight: "600",
              }}
            >
              {fmtCOPSimbolo(reporte.costo_total)}
            </div>
          </div>

          {/* Margen % */}
          <div
            style={{
              background: "#121416",
              border: "1px solid #2a2d32",
              borderRadius: "8px",
              padding: "14px 16px",
            }}
          >
            <div
              style={{
                color: "#9ca1a8",
                fontSize: "11px",
                fontWeight: 500,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                marginBottom: "6px",
              }}
            >
              Margen
            </div>
            <div
              style={{
                color: margenColor,
                fontSize: "16px",
                fontWeight: "600",
              }}
            >
              {fmtPct(reporte.margen_porcentual)}
            </div>
          </div>
        </div>
      </div>

      {/* ── SECCIÓN 3: Top Ganancia + Alertas Stock ───────────────────────── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "20px",
          alignItems: "start",
        }}
      >
        {/* Top 5 por Ganancia */}
        <div
          style={{
            background: "#16181a",
            border: "1px solid #2a2d32",
            borderRadius: "10px",
            padding: "20px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              marginBottom: "16px",
            }}
          >
            <Package size={16} color="#5294e2" />
            <span
              style={{
                color: "#e1e4ea",
                fontSize: "15px",
                fontWeight: "600",
              }}
            >
              Top 5 por Ganancia
            </span>
          </div>

          {topGanancia.length === 0 ? (
            <p
              style={{
                color: "#9ca1a8",
                fontSize: "13px",
                textAlign: "center",
                padding: "20px 0",
              }}
            >
              Sin datos de ventas aún.
            </p>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr
                  style={{
                    borderBottom: "1px solid #2a2d32",
                    color: "#9ca1a8",
                    fontSize: "11px",
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                  }}
                >
                  <th
                    style={{
                      padding: "6px 8px",
                      textAlign: "left",
                      fontWeight: "600",
                    }}
                  >
                    Producto
                  </th>
                  <th
                    style={{
                      padding: "6px 8px",
                      textAlign: "center",
                      fontWeight: "600",
                    }}
                  >
                    Unid.
                  </th>
                  <th
                    style={{
                      padding: "6px 8px",
                      textAlign: "right",
                      fontWeight: "600",
                    }}
                  >
                    Ingresos
                  </th>
                  <th
                    style={{
                      padding: "6px 8px",
                      textAlign: "right",
                      fontWeight: "600",
                    }}
                  >
                    Ganancia
                  </th>
                  <th
                    style={{
                      padding: "6px 8px",
                      textAlign: "center",
                      fontWeight: "600",
                    }}
                  >
                    Margen
                  </th>
                </tr>
              </thead>
              <tbody>
                {topGanancia.map((p, i) => {
                  const pMargenColor =
                    p.margen_porcentual > 20
                      ? "#2ecc71"
                      : p.margen_porcentual >= 10
                        ? "#f0a047"
                        : "#f04747";
                  const pMargenBg =
                    p.margen_porcentual > 20
                      ? "#0d1f12"
                      : p.margen_porcentual >= 10
                        ? "#1e1a0f"
                        : "#1e1214";
                  return (
                    <tr key={i} style={{ borderBottom: "1px solid #1e2124" }}>
                      <td style={{ padding: "8px" }}>
                        <div
                          style={{
                            color: "#e1e4ea",
                            fontSize: "13px",
                            fontWeight: 500,
                          }}
                        >
                          {p.nombre}
                        </div>
                        <div
                          style={{
                            color: "#9ca1a8",
                            fontSize: "11px",
                            fontFamily: "monospace",
                          }}
                        >
                          {p.codigo}
                        </div>
                      </td>
                      <td
                        style={{
                          padding: "8px",
                          textAlign: "center",
                          color: "#5294e2",
                          fontWeight: "700",
                          fontSize: "14px",
                        }}
                      >
                        {p.total_vendido === 0 ? "-" : p.total_vendido}
                      </td>
                      <td
                        style={{
                          padding: "8px",
                          textAlign: "right",
                          color: "#e1e4ea",
                          fontSize: "13px",
                        }}
                      >
                        {p.ingresos === 0 ? "-" : fmtCOPSimbolo(p.ingresos)}
                      </td>
                      <td
                        style={{
                          padding: "8px",
                          textAlign: "right",
                          color: "#2ecc71",
                          fontWeight: "600",
                          fontSize: "13px",
                        }}
                      >
                        {p.ganancia === 0 ? "-" : fmtCOPSimbolo(p.ganancia)}
                      </td>
                      <td style={{ padding: "8px", textAlign: "center" }}>
                        {p.total_vendido === 0 ? (
                          <span style={{ color: "#9ca1a8" }}>-</span>
                        ) : (
                          <span
                            style={{
                              background: pMargenBg,
                              color: pMargenColor,
                              border: `1px solid ${pMargenColor}`,
                              borderRadius: "4px",
                              padding: "2px 6px",
                              fontSize: "11px",
                              fontWeight: "700",
                            }}
                          >
                            {fmtPct(p.margen_porcentual)}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Alertas de Stock Crítico */}
        <div
          style={{
            background: "#16181a",
            border: "1px solid #2a2d32",
            borderRadius: "10px",
            padding: "20px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              marginBottom: "16px",
            }}
          >
            <AlertTriangle size={16} color="#f0a047" />
            <span
              style={{
                color: "#e1e4ea",
                fontSize: "15px",
                fontWeight: "600",
              }}
            >
              Alertas de Stock Crítico
            </span>
          </div>

          {alertas.length === 0 ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                padding: "24px 0",
                color: "#2ecc71",
                fontSize: "13px",
              }}
            >
              <CheckCircle size={16} color="#2ecc71" />
              Todo el inventario está en niveles normales.
            </div>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr
                  style={{
                    borderBottom: "1px solid #2a2d32",
                    color: "#9ca1a8",
                    fontSize: "11px",
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                  }}
                >
                  <th
                    style={{
                      padding: "6px 8px",
                      textAlign: "left",
                      fontWeight: "600",
                    }}
                  >
                    Código
                  </th>
                  <th
                    style={{
                      padding: "6px 8px",
                      textAlign: "left",
                      fontWeight: "600",
                    }}
                  >
                    Producto
                  </th>
                  <th
                    style={{
                      padding: "6px 8px",
                      textAlign: "center",
                      fontWeight: "600",
                    }}
                  >
                    Stock
                  </th>
                </tr>
              </thead>
              <tbody>
                {alertas.map((a) => {
                  const stockColor = a.stock <= 2 ? "#f04747" : "#f0a047";
                  return (
                    <tr
                      key={a.id}
                      style={{ borderBottom: "1px solid #1e2124" }}
                    >
                      <td
                        style={{
                          padding: "8px",
                          color: "#9ca1a8",
                          fontSize: "12px",
                          fontFamily: "monospace",
                        }}
                      >
                        {a.codigo}
                      </td>
                      <td
                        style={{
                          padding: "8px",
                          color: "#e1e4ea",
                          fontSize: "13px",
                        }}
                      >
                        {a.nombre}
                      </td>
                      <td style={{ padding: "8px", textAlign: "center" }}>
                        <span
                          style={{
                            background: a.stock <= 2 ? "#2a1414" : "#2a1e0d",
                            color: stockColor,
                            border: `1px solid ${stockColor}`,
                            borderRadius: "4px",
                            padding: "2px 8px",
                            fontSize: "12px",
                            fontWeight: "700",
                          }}
                        >
                          {a.stock}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
