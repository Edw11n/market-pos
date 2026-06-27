import React, { useState, useEffect, useRef, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { FormProducto } from "./features/caja/components/FormProducto";
import { TablaVenta } from "./features/caja/components/TablaVenta";
import { PantallaBloqueada } from "./features/caja/components/PantallaBloqueada";
import { ModalPago } from "./features/caja/components/ModalPago";
import { PanelCaja } from "./features/caja/components/PanelCaja";
import { DashboardView } from "./features/analiticas/DashboardView";
import { BuscadorProductos } from "./features/ventas/BuscadorProductos";
import useKeyboardShortcuts from "./features/caja/hooks/useKeyboardShortcuts";
import {
  Producto,
  ItemVenta,
  Turno,
  ResumenCierre,
  VentaRegistrada,
} from "./features/caja/types";
import {
  LuShoppingCart,
  LuPackage,
  LuChartBar,
  LuStore,
  LuSettings,
} from "react-icons/lu";
import "./App.css";

type VistaActual = "ventas" | "inventario" | "dashboard";

function App() {
  // ── Estado global ────────────────────────────────────────────────────────
  const [turnoActivo, setTurnoActivo] = useState<Turno | null>(null);
  const [cargandoTurno, setCargandoTurno] = useState(true);
  const [vista, setVista] = useState<VistaActual>("ventas");
  const [inputCodigo, setInputCodigo] = useState("");
  const [listaVenta, setListaVenta] = useState<ItemVenta[]>([]);
  const [errorCaja, setErrorCaja] = useState("");
  const [mensajeExito, setMensajeExito] = useState("");
  const [modalPagoAbierto, setModalPagoAbierto] = useState(false);
  const [itemSeleccionado, setItemSeleccionado] = useState<number | null>(null);
  const [panelCajaAbierto, setPanelCajaAbierto] = useState(false);
  const [ultimaVentaId, setUltimaVentaId] = useState<number | null>(null);
  const [imprimiendoTicket, setImprimiendoTicket] = useState(false);
  const [errorImpresion, setErrorImpresion] = useState("");
  const inputCodigoRef = useRef<HTMLInputElement>(null);

  // Dirección del emulador ESC/POS (o impresora real en red)
  const PRINTER_ADDRESS = "127.0.0.1:9100";

  // ── Carga inicial: verificar turno activo ────────────────────────────────
  useEffect(() => {
    invoke<Turno>("verificar_turno_activo")
      .then((turno) => setTurnoActivo(turno))
      .catch(() => setTurnoActivo(null))
      .finally(() => setCargandoTurno(false));
  }, []);

  // ── Shortcuts de teclado ─────────────────────────────────────────────────
  useKeyboardShortcuts({
    onF1: () => inputCodigoRef.current?.focus(),
    onF10: () => {
      if (listaVenta.length > 0 && turnoActivo) setModalPagoAbierto(true);
    },
    onEsc: () => {
      setModalPagoAbierto(false);
      setPanelCajaAbierto(false);
    },
    onDelete: () => {
      if (itemSeleccionado !== null) {
        setListaVenta((prev) => prev.filter((_, i) => i !== itemSeleccionado));
        setItemSeleccionado(null);
      }
    },
    onPlus: () => {
      if (itemSeleccionado !== null) {
        setListaVenta((prev) =>
          prev.map((item, i) =>
            i === itemSeleccionado
              ? {
                  ...item,
                  cantidad: item.cantidad + 1,
                  total: (item.cantidad + 1) * item.producto.precio,
                }
              : item,
          ),
        );
      }
    },
    onMinus: () => {
      if (itemSeleccionado !== null) {
        setListaVenta((prev) => {
          const item = prev[itemSeleccionado];
          if (item.cantidad <= 1) {
            setItemSeleccionado(null);
            return prev.filter((_, i) => i !== itemSeleccionado);
          }
          return prev.map((it, i) =>
            i === itemSeleccionado
              ? {
                  ...it,
                  cantidad: it.cantidad - 1,
                  total: (it.cantidad - 1) * it.producto.precio,
                }
              : it,
          );
        });
      }
    },
    onEnterModal: () => {
      // ModalPago maneja Enter internamente a través de onKeyDown
    },
    isModalOpen: modalPagoAbierto,
  });

  // ── Escaneo de producto ──────────────────────────────────────────────────
  const procesarEscaneo = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setErrorCaja("");
      if (!inputCodigo.trim() || !turnoActivo) return;

      try {
        const producto = await invoke<Producto>("buscar_producto_local", {
          codigo: inputCodigo.trim(),
        });
        setListaVenta((prev) => {
          const existe = prev.find(
            (item) => item.producto.codigo === producto.codigo,
          );
          if (existe) {
            return prev.map((item) =>
              item.producto.codigo === producto.codigo
                ? {
                    ...item,
                    cantidad: item.cantidad + 1,
                    total: (item.cantidad + 1) * item.producto.precio,
                  }
                : item,
            );
          }
          return [...prev, { producto, cantidad: 1, total: producto.precio }];
        });
        setInputCodigo("");
      } catch (err) {
        setErrorCaja(String(err));
      }
    },
    [inputCodigo, turnoActivo],
  );

  // ── Agregar producto al carrito desde buscador ────────────────────────
  function agregarProductoAlCarrito(producto: Producto) {
    setErrorCaja("");
    setListaVenta((prev) => {
      const existe = prev.find(
        (item) => item.producto.codigo === producto.codigo,
      );
      if (existe) {
        return prev.map((item) =>
          item.producto.codigo === producto.codigo
            ? {
                ...item,
                cantidad: item.cantidad + 1,
                total: (item.cantidad + 1) * item.producto.precio,
              }
            : item,
        );
      }
      return [...prev, { producto, cantidad: 1, total: producto.precio }];
    });
  }

  // ── Venta registrada exitosamente ────────────────────────────────────────
  function handleVentaRegistrada(resultado: VentaRegistrada) {
    setModalPagoAbierto(false);
    setListaVenta([]);
    setItemSeleccionado(null);
    setUltimaVentaId(resultado.venta_id);
    setErrorImpresion("");
    setMensajeExito(
      resultado.mensaje ||
        `✓ Venta #${resultado.venta_id} registrada. Cambio: $${resultado.cambio_entregado.toLocaleString()}`,
    );
    // El mensaje de éxito se borra solo si el usuario no interactúa con impresión
    setTimeout(() => setMensajeExito(""), 8000);
    setTimeout(() => inputCodigoRef.current?.focus(), 100);
  }

  async function imprimirTicket() {
    if (ultimaVentaId === null) return;
    setImprimiendoTicket(true);
    setErrorImpresion("");
    try {
      await invoke<string>("imprimir_ticket", {
        ventaId: ultimaVentaId,
        printerAddress: PRINTER_ADDRESS,
      });
      setMensajeExito(
        `✓ Ticket de venta #${ultimaVentaId} enviado a la impresora.`,
      );
      setUltimaVentaId(null);
      setTimeout(() => setMensajeExito(""), 4000);
    } catch (err) {
      setErrorImpresion(String(err));
    } finally {
      setImprimiendoTicket(false);
    }
  }

  // ── Turno cerrado ────────────────────────────────────────────────────────
  function handleTurnoCerrado(_resumen: ResumenCierre) {
    setPanelCajaAbierto(false);
    setTurnoActivo(null);
    setListaVenta([]);
    setItemSeleccionado(null);
    setVista("ventas");
  }

  const totalPagar = listaVenta.reduce((acc, item) => acc + item.total, 0);

  // ── Splash de carga ──────────────────────────────────────────────────────
  if (cargandoTurno) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: "100vh",
          background: "#121416",
          flexDirection: "column",
          gap: "16px",
        }}
      >
        <LuStore size={40} color="#5294e2" />
        <p style={{ color: "#9ca1a8", fontSize: "15px", margin: 0 }}>
          Iniciando sistema...
        </p>
      </div>
    );
  }

  // ── Sin turno: pantalla de bienvenida ────────────────────────────────────
  if (!turnoActivo) {
    return (
      <PantallaBloqueada onTurnoAbierto={(turno) => setTurnoActivo(turno)} />
    );
  }

  // ── App principal ────────────────────────────────────────────────────────
  return (
    <div
      style={{
        display: "flex",
        height: "100vh",
        background: "#121416",
        color: "#e1e4ea",
        fontFamily: "system-ui, -apple-system, sans-serif",
        overflow: "hidden",
      }}
    >
      {/* ── SIDEBAR ─────────────────────────────────────────────────────── */}
      <aside
        style={{
          width: "64px",
          background: "#16181a",
          borderRight: "1px solid #2a2d32",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          padding: "16px 0",
          gap: "4px",
          flexShrink: 0,
        }}
      >
        {/* Logo */}
        <div
          style={{
            width: "36px",
            height: "36px",
            background: "#244263",
            borderRadius: "8px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: "12px",
          }}
        >
          <LuStore size={18} color="#5294e2" />
        </div>

        {/* Botones de navegación */}
        <NavButton
          icon={<LuShoppingCart size={20} />}
          label="Ventas"
          active={vista === "ventas"}
          onClick={() => setVista("ventas")}
        />
        <NavButton
          icon={<LuPackage size={20} />}
          label="Inventario"
          active={vista === "inventario"}
          onClick={() => setVista("inventario")}
        />
        <NavButton
          icon={<LuChartBar size={20} />}
          label="Dashboard"
          active={vista === "dashboard"}
          onClick={() => setVista("dashboard")}
        />

        {/* Spacer */}
        <div style={{ flex: 1 }} />

        {/* Botón de turno / configuración */}
        <div
          style={{
            width: "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "4px",
            paddingBottom: "8px",
          }}
        >
          <div
            style={{
              color: "#9ca1a8",
              fontSize: "9px",
              textTransform: "uppercase",
              letterSpacing: "0.05em",
              textAlign: "center",
              maxWidth: "52px",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
            title={turnoActivo.usuario_nombre}
          >
            {turnoActivo.usuario_nombre.split(" ")[0]}
          </div>
          <button
            onClick={() => setPanelCajaAbierto(true)}
            title="Turno / Caja"
            style={{
              width: "40px",
              height: "40px",
              background: panelCajaAbierto ? "#244263" : "transparent",
              border: panelCajaAbierto
                ? "1px solid #5294e2"
                : "1px solid transparent",
              borderRadius: "8px",
              color: panelCajaAbierto ? "#5294e2" : "#9ca1a8",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              transition: "all 0.15s",
            }}
          >
            <LuSettings size={18} />
          </button>
        </div>
      </aside>

      {/* ── CONTENIDO PRINCIPAL ─────────────────────────────────────────── */}
      <main
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          position: "relative",
        }}
      >
        {/* ── VISTA: VENTAS ──────────────────────────────────────────────── */}
        {vista === "ventas" && (
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              padding: "20px",
              gap: "16px",
              overflow: "hidden",
            }}
          >
            {/* Header de vista */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexShrink: 0,
              }}
            >
              <div>
                <h1
                  style={{
                    color: "#e1e4ea",
                    fontSize: "18px",
                    fontWeight: "700",
                    margin: 0,
                  }}
                >
                  Punto de Venta
                </h1>
                <p
                  style={{
                    color: "#9ca1a8",
                    fontSize: "12px",
                    margin: "2px 0 0 0",
                  }}
                >
                  Turno: {turnoActivo.usuario_nombre}
                </p>
              </div>
              {listaVenta.length > 0 && (
                <button
                  onClick={() => setModalPagoAbierto(true)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "10px 18px",
                    background: "#1a4a2a",
                    color: "#2ecc71",
                    border: "1px solid #2ecc71",
                    borderRadius: "8px",
                    cursor: "pointer",
                    fontSize: "14px",
                    fontWeight: "700",
                    letterSpacing: "0.02em",
                  }}
                >
                  💳 Cobrar ${totalPagar.toLocaleString()}{" "}
                  <kbd
                    style={{
                      fontSize: "10px",
                      opacity: 0.7,
                      background: "#0d2a1a",
                      padding: "1px 4px",
                      borderRadius: "3px",
                      border: "1px solid #1a5a2a",
                    }}
                  >
                    F10
                  </kbd>
                </button>
              )}
            </div>

            {/* Input de escáner */}
            <div style={{ flexShrink: 0 }}>
              <form onSubmit={procesarEscaneo}>
                <div style={{ position: "relative" }}>
                  <input
                    ref={inputCodigoRef}
                    type="text"
                    value={inputCodigo}
                    onChange={(e) => {
                      setInputCodigo(e.target.value);
                      setErrorCaja("");
                    }}
                    placeholder="Escanear o escribir código de producto... [F1]"
                    autoFocus
                    style={{
                      width: "100%",
                      padding: "12px 44px 12px 14px",
                      background: "#16181a",
                      border: errorCaja
                        ? "1px solid #f04747"
                        : "1px solid #2a2d32",
                      borderRadius: "8px",
                      color: "#e1e4ea",
                      fontSize: "15px",
                      outline: "none",
                      boxSizing: "border-box",
                      transition: "border-color 0.2s",
                    }}
                    onFocus={(e) => {
                      if (!errorCaja) e.target.style.borderColor = "#5294e2";
                    }}
                    onBlur={(e) => {
                      if (!errorCaja) e.target.style.borderColor = "#2a2d32";
                    }}
                  />
                  <button
                    type="submit"
                    style={{
                      position: "absolute",
                      right: "8px",
                      top: "50%",
                      transform: "translateY(-50%)",
                      background: "transparent",
                      border: "none",
                      color: "#9ca1a8",
                      cursor: "pointer",
                      padding: "4px",
                      fontSize: "16px",
                    }}
                    title="Buscar"
                  >
                    ⏎
                  </button>
                </div>
              </form>

              {/* Error */}
              {errorCaja && (
                <div
                  style={{
                    marginTop: "8px",
                    padding: "8px 12px",
                    background: "#1e1214",
                    border: "1px solid #f04747",
                    borderRadius: "6px",
                    color: "#f04747",
                    fontSize: "13px",
                  }}
                >
                  {errorCaja}
                </div>
              )}

              {/* Mensaje de éxito + botón de impresión */}
              {mensajeExito && (
                <div
                  style={{
                    marginTop: "8px",
                    padding: "10px 14px",
                    background: "#0d1f12",
                    border: "1px solid #2ecc71",
                    borderRadius: "6px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "12px",
                  }}
                >
                  <span
                    style={{
                      color: "#2ecc71",
                      fontSize: "13px",
                      fontWeight: "500",
                    }}
                  >
                    {mensajeExito}
                  </span>
                  {ultimaVentaId !== null && (
                    <button
                      onClick={imprimirTicket}
                      disabled={imprimiendoTicket}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "6px 12px",
                        background: imprimiendoTicket ? "#1a2a20" : "#163524",
                        color: imprimiendoTicket ? "#4a8a5a" : "#2ecc71",
                        border: "1px solid #2ecc71",
                        borderRadius: "5px",
                        cursor: imprimiendoTicket ? "not-allowed" : "pointer",
                        fontSize: "12px",
                        fontWeight: "600",
                        whiteSpace: "nowrap",
                        flexShrink: 0,
                        transition: "all 0.15s",
                      }}
                      title={`Imprimir ticket de venta #${ultimaVentaId} en ${PRINTER_ADDRESS}`}
                    >
                      {imprimiendoTicket
                        ? "⏳ Enviando..."
                        : "🖨️ Imprimir Ticket"}
                    </button>
                  )}
                </div>
              )}

              {/* Error de impresión */}
              {errorImpresion && (
                <div
                  style={{
                    marginTop: "6px",
                    padding: "8px 12px",
                    background: "#1e1214",
                    border: "1px solid #f04747",
                    borderRadius: "6px",
                    color: "#f04747",
                    fontSize: "12px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                  }}
                >
                  <span>🖨️ {errorImpresion}</span>
                  <button
                    onClick={imprimirTicket}
                    disabled={imprimiendoTicket}
                    style={{
                      background: "transparent",
                      border: "1px solid #f04747",
                      color: "#f04747",
                      cursor: "pointer",
                      fontSize: "11px",
                      padding: "3px 8px",
                      borderRadius: "4px",
                      whiteSpace: "nowrap",
                      flexShrink: 0,
                    }}
                  >
                    Reintentar
                  </button>
                </div>
              )}
            </div>

            {/* Separador buscador por nombre */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                flexShrink: 0,
              }}
            >
              <div style={{ flex: 1, height: "1px", background: "#2a2d32" }} />
              <span
                style={{
                  color: "#4e5257",
                  fontSize: "11px",
                  fontWeight: 500,
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                  whiteSpace: "nowrap",
                }}
              >
                O buscar por nombre
              </span>
              <div style={{ flex: 1, height: "1px", background: "#2a2d32" }} />
            </div>

            <div style={{ flexShrink: 0 }}>
              <BuscadorProductos
                onProductoSeleccionado={agregarProductoAlCarrito}
              />
            </div>

            {/* Tabla de venta */}
            <div
              style={{
                flex: 1,
                minHeight: 0,
                display: "flex",
                flexDirection: "column",
              }}
            >
              <TablaVenta
                listaVenta={listaVenta}
                setListaVenta={setListaVenta}
                inputRef={inputCodigoRef}
                selectedIndex={itemSeleccionado}
                setSelectedIndex={setItemSeleccionado}
              />
            </div>

            {/* Total en pie */}
            {listaVenta.length > 0 && (
              <div
                style={{
                  flexShrink: 0,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "14px 18px",
                  background: "#16181a",
                  border: "1px solid #2a2d32",
                  borderRadius: "8px",
                }}
              >
                <div style={{ color: "#9ca1a8", fontSize: "13px" }}>
                  {listaVenta.reduce((acc, i) => acc + i.cantidad, 0)}{" "}
                  artículo(s)
                </div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    gap: "8px",
                  }}
                >
                  <span style={{ color: "#9ca1a8", fontSize: "14px" }}>
                    Total:
                  </span>
                  <span
                    style={{
                      color: "#2ecc71",
                      fontSize: "22px",
                      fontWeight: "700",
                      letterSpacing: "-0.5px",
                    }}
                  >
                    ${totalPagar.toLocaleString()}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── VISTA: INVENTARIO ──────────────────────────────────────────── */}
        {vista === "inventario" && (
          <div
            style={{
              flex: 1,
              padding: "20px",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
              overflowY: "auto",
            }}
          >
            <div>
              <h1
                style={{
                  color: "#e1e4ea",
                  fontSize: "18px",
                  fontWeight: "700",
                  margin: "0 0 4px 0",
                }}
              >
                Inventario
              </h1>
              <p style={{ color: "#9ca1a8", fontSize: "12px", margin: 0 }}>
                Registrar y gestionar productos
              </p>
            </div>
            <FormProducto />
          </div>
        )}

        {/* ── VISTA: DASHBOARD ───────────────────────────────────────────── */}
        {vista === "dashboard" && (
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
            }}
          >
            <DashboardView />
          </div>
        )}
      </main>

      {/* ── PANEL CAJA (overlay lateral) ─────────────────────────────────── */}
      {panelCajaAbierto && (
        <>
          {/* Backdrop */}
          <div
            onClick={() => setPanelCajaAbierto(false)}
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(0,0,0,0.5)",
              zIndex: 900,
            }}
          />
          {/* Panel */}
          <div
            style={{
              position: "fixed",
              top: 0,
              right: 0,
              bottom: 0,
              width: "300px",
              background: "#16181a",
              borderLeft: "1px solid #2a2d32",
              zIndex: 901,
              overflowY: "auto",
              boxShadow: "-8px 0 32px rgba(0,0,0,0.4)",
            }}
          >
            {/* Header panel */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "16px 20px",
                borderBottom: "1px solid #2a2d32",
                background: "#1a1c1e",
              }}
            >
              <span
                style={{
                  color: "#e1e4ea",
                  fontWeight: "600",
                  fontSize: "14px",
                }}
              >
                ⚙️ Turno de Caja
              </span>
              <button
                onClick={() => setPanelCajaAbierto(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#9ca1a8",
                  cursor: "pointer",
                  fontSize: "16px",
                }}
              >
                ✕
              </button>
            </div>
            <PanelCaja turno={turnoActivo} onCerrarTurno={handleTurnoCerrado} />
          </div>
        </>
      )}

      {/* ── MODAL DE PAGO ────────────────────────────────────────────────── */}
      <ModalPago
        isOpen={modalPagoAbierto}
        totalVenta={totalPagar}
        turnoId={turnoActivo.id}
        listaItems={listaVenta}
        onVentaRegistrada={handleVentaRegistrada}
        onCerrar={() => setModalPagoAbierto(false)}
      />
    </div>
  );
}

// ── Componente auxiliar: botón de navegación del sidebar ─────────────────────
interface NavButtonProps {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
}

function NavButton({ icon, label, active, onClick }: NavButtonProps) {
  const [hovered, setHovered] = useState(false);

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      title={label}
      style={{
        width: "40px",
        height: "40px",
        background: active ? "#244263" : hovered ? "#1e2124" : "transparent",
        border: active ? "1px solid #2a5a8a" : "1px solid transparent",
        borderRadius: "8px",
        color: active ? "#5294e2" : hovered ? "#e1e4ea" : "#9ca1a8",
        cursor: "pointer",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        transition: "all 0.15s",
        marginBottom: "2px",
      }}
    >
      {icon}
    </button>
  );
}

export default App;
