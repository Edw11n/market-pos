import React, { useState, useEffect, useRef, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Search, Loader } from "lucide-react";
import { Producto } from "../caja/types";
import { fmtCOPSimbolo } from "../../utils/formato";

interface BuscadorProductosProps {
  onProductoSeleccionado: (producto: Producto) => void;
}

export function BuscadorProductos({
  onProductoSeleccionado,
}: BuscadorProductosProps) {
  const [query, setQuery] = useState("");
  const [resultados, setResultados] = useState<Producto[]>([]);
  const [cargando, setCargando] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const [indiceActivo, setIndiceActivo] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const contenedorRef = useRef<HTMLDivElement>(null);

  // Debounce: buscar cuando query cambia (>= 2 caracteres)
  useEffect(() => {
    if (query.length < 2) {
      setResultados([]);
      setAbierto(false);
      return;
    }

    setCargando(true);
    setAbierto(true);

    const timer = setTimeout(async () => {
      try {
        const data = await invoke<Producto[]>("buscar_productos_por_nombre", {
          nombre: query,
        });
        setResultados(data);
        setIndiceActivo(0);
      } catch {
        setResultados([]);
      } finally {
        setCargando(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query]);

  // Cerrar dropdown al hacer click fuera
  useEffect(() => {
    function handleMouseDown(e: MouseEvent) {
      if (
        contenedorRef.current &&
        !contenedorRef.current.contains(e.target as Node)
      ) {
        setAbierto(false);
      }
    }
    document.addEventListener("mousedown", handleMouseDown);
    return () => document.removeEventListener("mousedown", handleMouseDown);
  }, []);

  function seleccionar(producto: Producto) {
    onProductoSeleccionado(producto);
    setQuery("");
    setResultados([]);
    setAbierto(false);
    inputRef.current?.focus();
  }

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (!abierto || resultados.length === 0) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setIndiceActivo((prev) => Math.min(prev + 1, resultados.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setIndiceActivo((prev) => Math.max(prev - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (resultados[indiceActivo]) {
          seleccionar(resultados[indiceActivo]);
        }
      } else if (e.key === "Escape") {
        setAbierto(false);
      }
    },
    [abierto, resultados, indiceActivo],
  );

  const mostrarDropdown = abierto && query.length >= 2;

  return (
    <div ref={contenedorRef} style={{ position: "relative", width: "100%" }}>
      {/* Input con icono */}
      <div style={{ position: "relative" }}>
        <Search
          size={15}
          color="#9ca1a8"
          style={{
            position: "absolute",
            left: "12px",
            top: "50%",
            transform: "translateY(-50%)",
            pointerEvents: "none",
          }}
        />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => {
            if (query.length >= 2) setAbierto(true);
          }}
          placeholder="Buscar producto por nombre..."
          style={{
            width: "100%",
            padding: "12px 14px 12px 36px",
            background: "#16181a",
            border: "1px solid #2a2d32",
            borderRadius: "8px",
            color: "#e1e4ea",
            fontSize: "14px",
            outline: "none",
            boxSizing: "border-box",
            transition: "border-color 0.2s",
          }}
          onMouseEnter={(e) =>
            ((e.currentTarget as HTMLInputElement).style.borderColor =
              "#5294e2")
          }
          onMouseLeave={(e) =>
            ((e.currentTarget as HTMLInputElement).style.borderColor =
              "#2a2d32")
          }
        />
      </div>

      {/* Dropdown de resultados */}
      {mostrarDropdown && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 4px)",
            left: 0,
            width: "100%",
            zIndex: 500,
            background: "#1e2124",
            border: "1px solid #2a2d32",
            borderRadius: "8px",
            maxHeight: "280px",
            overflowY: "auto",
            boxShadow: "0 8px 24px rgba(0,0,0,0.5)",
          }}
        >
          {cargando && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "14px",
                color: "#9ca1a8",
                fontSize: "13px",
              }}
            >
              <Loader
                size={14}
                style={{ animation: "spin 1s linear infinite" }}
              />
              Buscando...
            </div>
          )}

          {!cargando && resultados.length === 0 && (
            <div
              style={{
                padding: "14px",
                color: "#9ca1a8",
                fontSize: "13px",
                textAlign: "center",
              }}
            >
              Sin resultados para &ldquo;{query}&rdquo;
            </div>
          )}

          {!cargando &&
            resultados.map((producto, i) => (
              <div
                key={producto.id}
                onMouseDown={() => seleccionar(producto)}
                onMouseEnter={() => setIndiceActivo(i)}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "10px 14px",
                  cursor: "pointer",
                  background: i === indiceActivo ? "#244263" : "transparent",
                  borderBottom:
                    i < resultados.length - 1 ? "1px solid #1e2124" : "none",
                  transition: "background 0.12s",
                }}
              >
                {/* Columna izquierda: nombre + código */}
                <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                  <span
                    style={{
                      color: "#e1e4ea",
                      fontWeight: "600",
                      fontSize: "13px",
                    }}
                  >
                    {producto.nombre}
                  </span>
                  <span
                    style={{
                      color: "#9ca1a8",
                      fontSize: "11px",
                      fontFamily: "monospace",
                    }}
                  >
                    {producto.codigo}
                  </span>
                </div>

                {/* Columna derecha: precio + stock */}
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-end",
                    gap: "2px",
                  }}
                >
                  <span
                    style={{
                      color: "#2ecc71",
                      fontWeight: "700",
                      fontSize: "13px",
                    }}
                  >
                    {fmtCOPSimbolo(producto.precio)}
                  </span>
                  <span
                    style={{
                      color: "#9ca1a8",
                      fontSize: "11px",
                    }}
                  >
                    {producto.stock} u.
                  </span>
                </div>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
