import React, { useState } from "react";
import { ItemVenta } from "../types";

interface TablaVentaProps {
  listaVenta: ItemVenta[];
  setListaVenta: React.Dispatch<React.SetStateAction<ItemVenta[]>>;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  selectedIndex: number | null;
  setSelectedIndex: React.Dispatch<React.SetStateAction<number | null>>;
}

export function TablaVenta({
  listaVenta,
  setListaVenta,
  inputRef,
  selectedIndex,
  setSelectedIndex,
}: TablaVentaProps) {
  const [confirmarCancelar, setConfirmarCancelar] = useState(false);

  function eliminarItem(index: number) {
    setListaVenta((prev) => prev.filter((_, i) => i !== index));
    if (selectedIndex === index) setSelectedIndex(null);
    else if (selectedIndex !== null && selectedIndex > index)
      setSelectedIndex(selectedIndex - 1);
  }

  function iniciarCancelar() {
    if (listaVenta.length === 0) return;
    setConfirmarCancelar(true);
  }

  function confirmarCancelacion() {
    setListaVenta([]);
    setSelectedIndex(null);
    setConfirmarCancelar(false);
    if (inputRef?.current) inputRef.current.focus();
  }

  function aborarCancelacion() {
    setConfirmarCancelar(false);
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        flex: 1,
        gap: "10px",
        minHeight: 0,
      }}
    >
      {/* Barra de acciones */}
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          alignItems: "center",
          gap: "8px",
        }}
      >
        {confirmarCancelar ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              background: "#1e1214",
              border: "1px solid #f04747",
              borderRadius: "6px",
              padding: "6px 12px",
              fontSize: "13px",
              color: "#e1e4ea",
            }}
          >
            <span>¿Cancelar toda la venta?</span>
            <button
              onClick={confirmarCancelacion}
              style={{
                background: "#f04747",
                color: "#fff",
                border: "none",
                borderRadius: "4px",
                padding: "4px 10px",
                cursor: "pointer",
                fontWeight: "bold",
                fontSize: "12px",
              }}
            >
              Sí, cancelar
            </button>
            <button
              onClick={aborarCancelacion}
              style={{
                background: "transparent",
                color: "#9ca1a8",
                border: "1px solid #2a2d32",
                borderRadius: "4px",
                padding: "4px 10px",
                cursor: "pointer",
                fontSize: "12px",
              }}
            >
              No
            </button>
          </div>
        ) : (
          listaVenta.length > 0 && (
            <button
              onClick={iniciarCancelar}
              style={{
                background: "transparent",
                color: "#f04747",
                border: "1px solid #f04747",
                padding: "6px 12px",
                borderRadius: "4px",
                fontSize: "13px",
                fontWeight: "bold",
                cursor: "pointer",
              }}
            >
              ❌ Cancelar Venta
            </button>
          )
        )}
      </div>

      {/* Tabla */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          background: "#16181a",
          borderRadius: "8px",
          border: "1px solid #2a2d32",
        }}
      >
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr
              style={{
                background: "#1e2124",
                borderBottom: "1px solid #2a2d32",
                color: "#9ca1a8",
                textAlign: "left",
                fontSize: "12px",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
              }}
            >
              <th style={{ padding: "10px 12px" }}>Producto</th>
              <th style={{ padding: "10px 12px" }}>Precio</th>
              <th style={{ padding: "10px 12px", textAlign: "center" }}>
                Cant.
              </th>
              <th style={{ padding: "10px 12px", textAlign: "right" }}>
                Total
              </th>
              <th style={{ padding: "10px 12px", width: "36px" }}></th>
            </tr>
          </thead>
          <tbody>
            {listaVenta.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  style={{
                    padding: "48px",
                    textAlign: "center",
                    color: "#9ca1a8",
                    fontStyle: "italic",
                    fontSize: "14px",
                  }}
                >
                  Esperando lectura de productos...
                </td>
              </tr>
            ) : (
              listaVenta.map((item, index) => {
                const isSelected = selectedIndex === index;
                const stockRestante = item.producto.stock - item.cantidad;

                return (
                  <tr
                    key={index}
                    onClick={() => setSelectedIndex(isSelected ? null : index)}
                    style={{
                      borderBottom: "1px solid #2a2d32",
                      background: isSelected ? "#1a2535" : "transparent",
                      borderLeft: isSelected
                        ? "3px solid #5294e2"
                        : "3px solid transparent",
                      cursor: "pointer",
                      transition: "background 0.1s",
                    }}
                  >
                    <td style={{ padding: "10px 12px", color: "#e1e4ea" }}>
                      <div style={{ fontWeight: 500, fontSize: "14px" }}>
                        {item.producto.nombre}
                      </div>
                      <div
                        style={{
                          color: "#9ca1a8",
                          fontSize: "11px",
                          marginTop: "2px",
                        }}
                      >
                        Stock:{" "}
                        <span
                          style={{
                            color: stockRestante <= 5 ? "#f04747" : "#5294e2",
                            fontWeight: "bold",
                          }}
                        >
                          {stockRestante}
                        </span>{" "}
                        u.
                      </div>
                    </td>
                    <td
                      style={{
                        padding: "10px 12px",
                        color: "#9ca1a8",
                        fontSize: "13px",
                        verticalAlign: "middle",
                      }}
                    >
                      ${item.producto.precio.toLocaleString()}
                    </td>
                    <td
                      style={{
                        padding: "10px 12px",
                        color: "#e1e4ea",
                        fontWeight: "bold",
                        textAlign: "center",
                        verticalAlign: "middle",
                        fontSize: "15px",
                      }}
                    >
                      {item.cantidad}
                    </td>
                    <td
                      style={{
                        padding: "10px 12px",
                        color: "#e1e4ea",
                        textAlign: "right",
                        fontWeight: "bold",
                        verticalAlign: "middle",
                        fontSize: "14px",
                      }}
                    >
                      ${item.total.toLocaleString()}
                    </td>
                    <td
                      style={{
                        padding: "6px 10px",
                        verticalAlign: "middle",
                        textAlign: "center",
                      }}
                    >
                      <DeleteButton onClick={() => eliminarItem(index)} />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Hints de teclado */}
      {listaVenta.length > 0 && (
        <div
          style={{
            display: "flex",
            gap: "16px",
            padding: "6px 10px",
            background: "#16181a",
            borderRadius: "6px",
            border: "1px solid #2a2d32",
            fontSize: "11px",
            color: "#9ca1a8",
          }}
        >
          <span>
            <kbd style={kbdStyle}>+</kbd> / <kbd style={kbdStyle}>-</kbd>{" "}
            Cantidad
          </span>
          <span>
            <kbd style={kbdStyle}>DEL</kbd> Eliminar
          </span>
          <span>
            <kbd style={kbdStyle}>F10</kbd> Cobrar
          </span>
          <span>
            <kbd style={kbdStyle}>F1</kbd> Escáner
          </span>
        </div>
      )}
    </div>
  );
}

// Botón eliminar con hover state
function DeleteButton({ onClick }: { onClick: () => void }) {
  const [hovered, setHovered] = useState(false);

  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: "transparent",
        border: "none",
        color: hovered ? "#f04747" : "#4a4f58",
        cursor: "pointer",
        padding: "2px 4px",
        borderRadius: "3px",
        fontSize: "14px",
        lineHeight: 1,
        transition: "color 0.15s",
      }}
      title="Eliminar item"
    >
      ✕
    </button>
  );
}

const kbdStyle: React.CSSProperties = {
  background: "#2a2d32",
  border: "1px solid #3f444c",
  borderRadius: "3px",
  padding: "1px 5px",
  fontSize: "10px",
  fontFamily: "monospace",
  color: "#e1e4ea",
};
