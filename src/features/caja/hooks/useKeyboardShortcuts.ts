import { useEffect, useCallback } from "react";

interface ShortcutHandlers {
  onF1: () => void;
  onF10: () => void;
  onEsc: () => void;
  onDelete: () => void;
  onPlus: () => void;
  onMinus: () => void;
  onEnterModal: () => void;
  isModalOpen: boolean;
}

const FORM_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

export default function useKeyboardShortcuts(handlers: ShortcutHandlers) {
  const {
    onF1,
    onF10,
    onEsc,
    onDelete,
    onPlus,
    onMinus,
    onEnterModal,
    isModalOpen,
  } = handlers;

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInFormField = FORM_TAGS.has(target.tagName);

      // F1: enfocar escáner — siempre capturar
      if (e.key === "F1") {
        e.preventDefault();
        onF1();
        return;
      }

      // F10: abrir modal de pago — siempre capturar
      if (e.key === "F10") {
        e.preventDefault();
        onF10();
        return;
      }

      // ESC: cerrar modal — siempre capturar
      if (e.key === "Escape") {
        onEsc();
        return;
      }

      // Enter en modal: confirmar venta
      if (e.key === "Enter" && isModalOpen) {
        e.preventDefault();
        onEnterModal();
        return;
      }

      // El resto de shortcuts NO deben activarse cuando el foco está en un campo de formulario
      if (isInFormField) return;

      // Delete / Backspace: eliminar item seleccionado
      if (e.key === "Delete") {
        e.preventDefault();
        onDelete();
        return;
      }

      // + / = / y: incrementar cantidad
      if (e.key === "+" || e.key === "=" || e.key === "y") {
        onPlus();
        return;
      }

      // -: decrementar cantidad
      if (e.key === "-") {
        onMinus();
        return;
      }
    },
    [onF1, onF10, onEsc, onDelete, onPlus, onMinus, onEnterModal, isModalOpen]
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [handleKeyDown]);
}
