/** Días completos desde una fecha (ms), o null si nunca. */
export function daysSince(ts: number | null | undefined, now = Date.now()): number | null {
  if (!ts) return null;
  return Math.floor((now - ts) / 86_400_000);
}

/**
 * ¿Mostrar «Hacé tu respaldo»? Cada 7 días desde el último respaldo; si nunca
 * hubo uno, a partir de 7 días de uso. «Más tarde» lo pospone un día.
 */
export function backupDue(opts: { lastBackupAt?: number | null; firstUseAt?: number | null; snoozedUntil?: number | null; now?: number }): boolean {
  const now = opts.now ?? Date.now();
  if (opts.snoozedUntil && now < opts.snoozedUntil) return false;
  const since = opts.lastBackupAt ?? opts.firstUseAt;
  if (!since) return false;
  return now - since >= 7 * 86_400_000;
}
