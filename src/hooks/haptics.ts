/** Copia local del ajuste «Vibración» para leerlo sin esperar a la base. */
export const HAPTICS_KEY = 'luztoria-vibracion';

/** Vibración corta en Android. En equipos sin vibración no hace nada. */
export function vibrate(pattern: number | number[]): void {
  if (localStorage.getItem(HAPTICS_KEY) === '0') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if ('vibrate' in navigator) navigator.vibrate(pattern);
}

export const HAPTIC: Record<'complete' | 'minimum' | 'undo', number | number[]> = {
  complete: [18, 40, 28],
  minimum: 12,
  undo: 8,
};
