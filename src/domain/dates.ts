import type { ISODate, Weekday } from '../db/types';

const pad = (n: number) => String(n).padStart(2, '0');

/** Fecha local -> 'YYYY-MM-DD'. Nunca usar toISOString (es UTC). */
export function toISODate(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 'YYYY-MM-DD' -> Date a mediodía local (a salvo de cambios de hora). */
export function fromISODate(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export function today(now: Date = new Date()): ISODate {
  return toISODate(now);
}

/** El día de la app cierra a esta hora: lo hecho a la 1 a. m. todavía es de la noche anterior. */
export const DAY_CLOSES = 3;

/** El día que se está viviendo. Para la plata se usa `today`, la fecha real. */
export function livedDay(now: Date = new Date()): ISODate {
  return now.getHours() < DAY_CLOSES ? addDays(toISODate(now), -1) : toISODate(now);
}

export function addDays(s: ISODate, n: number): ISODate {
  const d = fromISODate(s);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

/** 1 = lunes … 7 = domingo. */
export function weekday(s: ISODate): Weekday {
  const js = fromISODate(s).getDay(); // 0 = domingo
  return (js === 0 ? 7 : js) as Weekday;
}

/** Lunes de la semana que contiene `s`. */
export function weekStart(s: ISODate): ISODate {
  return addDays(s, 1 - weekday(s));
}

/** Rango inclusivo de fechas. */
export function dateRange(from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

const longDate = new Intl.DateTimeFormat('es-CR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

/** "domingo 14 de diciembre" */
export function formatLongDate(s: ISODate): string {
  return longDate.format(fromISODate(s));
}

export function greeting(now: Date = new Date()): string {
  const h = now.getHours();
  // En Costa Rica oscurece cerca de las 6 p. m. todo el año.
  if (h < 4) return 'Buenas noches';
  if (h < 12) return 'Buenos días';
  if (h < 18) return 'Buenas tardes';
  return 'Buenas noches';
}

export const WEEKDAY_SHORT: Record<Weekday, string> = {
  1: 'L',
  2: 'K',
  3: 'M',
  4: 'J',
  5: 'V',
  6: 'S',
  7: 'D',
};

export const WEEKDAY_NAME: Record<Weekday, string> = {
  1: 'lunes',
  2: 'martes',
  3: 'miércoles',
  4: 'jueves',
  5: 'viernes',
  6: 'sábado',
  7: 'domingo',
};
