import { useCallback, useRef, useState } from 'react';

interface Options {
  onTap: () => void;
  onLongPress: () => void;
  delay?: number;
}

/**
 * Toque vs. mantener presionado con Pointer Events (dedo, mouse y lápiz).
 * Se cancela si el dedo se mueve (para no marcar al hacer scroll).
 * `pressing` permite dibujar el avance de la presión.
 */
export function useLongPress({ onTap, onLongPress, delay = 500 }: Options) {
  const timer = useRef<number | undefined>(undefined);
  const fired = useRef(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [pressing, setPressing] = useState(false);

  const clear = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    start.current = null;
    setPressing(false);
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      fired.current = false;
      start.current = { x: e.clientX, y: e.clientY };
      setPressing(true);
      timer.current = window.setTimeout(() => {
        fired.current = true;
        setPressing(false);
        onLongPress();
      }, delay);
    },
    [delay, onLongPress],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!start.current) return;
      const dx = e.clientX - start.current.x;
      const dy = e.clientY - start.current.y;
      if (dx * dx + dy * dy > 100) clear();
    },
    [clear],
  );

  const onPointerUp = useCallback(() => {
    const wasPressing = start.current !== null;
    clear();
    if (wasPressing && !fired.current) onTap();
  }, [clear, onTap]);

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      // Teclado: Enter / Espacio = completo · M = versión mínima.
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onTap();
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        onLongPress();
      }
    },
    [onTap, onLongPress],
  );

  return {
    pressing,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerLeave: clear,
      onPointerCancel: clear,
      onKeyDown,
      onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    },
  };
}
