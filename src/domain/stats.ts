import type { Categoria, Habit, HabitLog, ISODate, LogLevel, Weekday } from '../db/types';
import { addDays, dateRange, fromISODate, toISODate, weekday, weekStart } from './dates';
import { missingOn } from './gaps';
import { isScheduled } from './schedule';

/* ------------------------------------------------------------------ */
/* Índice de registros                                                 */
/* ------------------------------------------------------------------ */

export type LogIndex = Map<string, LogLevel>;

export function indexLogs(logs: HabitLog[]): LogIndex {
  return new Map(logs.map((l) => [`${l.habitId}|${l.date}`, l.level]));
}

/** Cuántas veces se hizo un hábito en la semana de `date`. */
export function doneInWeek(h: Habit, idx: LogIndex, date: ISODate): number {
  const monday = weekStart(date);
  return dateRange(monday, addDays(monday, 6)).filter((d) => isDone(levelOf(idx, h.id, d))).length;
}

const isDone = (l: LogLevel | undefined) => l === 'full' || l === 'minimum';

/**
 * Hábito de «N veces por semana»: un día sin hacerlo es fallo solo si ya no
 * quedaban días libres. Así la semana suma exactamente N − hechos fallos.
 */
export function weeklyDue(h: Habit, idx: LogIndex, date: ISODate): boolean {
  if (h.frequency.kind !== 'weekly') return true;
  const monday = weekStart(date);
  const from = h.createdAt > monday ? h.createdAt : monday;
  const week = dateRange(from, addDays(monday, 6));
  const free = week.length - Math.min(h.frequency.times, week.length);
  const skipped = week.filter((d) => d <= date && !isDone(levelOf(idx, h.id, d))).length;
  return skipped > free;
}

const levelOf = (idx: LogIndex, habitId: string, date: ISODate) => idx.get(`${habitId}|${date}`);

/* ------------------------------------------------------------------ */
/* Días que cuentan                                                    */
/* ------------------------------------------------------------------ */

/** Último día en que el hábito cuenta: hoy, o el día en que se archivó. */
function lastActiveDay(h: Habit, today: ISODate): ISODate {
  return h.archivedAt && h.archivedAt < today ? h.archivedAt : today;
}

/** ¿El hábito tocaba ese día y ya existía (y no estaba archivado)? Si no había nada de la lista, no cuenta. */
export function counts(h: Habit, date: ISODate, today: ISODate): boolean {
  return date >= h.createdAt && date <= lastActiveDay(h, today) && isScheduled(h.frequency, date) && missingOn(h, date) !== 'all';
}

/**
 * Regla para hoy: si todavía no lo marcaste, hoy no cuenta como fallo
 * (el día no ha terminado). Si ya lo marcaste, sí suma.
 */
export function dayStatus(idx: LogIndex, h: Habit, date: ISODate, today: ISODate): 'full' | 'minimum' | 'miss' | null {
  if (!counts(h, date, today)) return null;
  const lvl = levelOf(idx, h.id, date);
  if (lvl === 'fail') return 'miss';
  if (lvl) return lvl;
  if (date === today || !weeklyDue(h, idx, date)) return null;
  // El día en que empieza un hábito no cuenta en contra.
  if (date === h.createdAt && h.frequency.kind !== 'weekly') return null;
  return 'miss';
}

/* ------------------------------------------------------------------ */
/* Tasas                                                               */
/* ------------------------------------------------------------------ */

export interface Rate {
  scheduled: number;
  done: number;
  minimum: number;
  /** 0 a 1; 0 si no había días programados */
  rate: number;
}

const rateOf = (scheduled: number, done: number, minimum: number): Rate => ({
  scheduled,
  done,
  minimum,
  rate: scheduled ? done / scheduled : 0,
});

export function habitRate(h: Habit, idx: LogIndex, from: ISODate, to: ISODate, today: ISODate): Rate {
  let scheduled = 0,
    done = 0,
    minimum = 0;
  const end = to < today ? to : today;
  for (const d of dateRange(from, end)) {
    const e = dayStatus(idx, h, d, today);
    if (!e) continue;
    scheduled++;
    if (e !== 'miss') {
      done++;
      if (e === 'minimum') minimum++;
    }
  }
  return rateOf(scheduled, done, minimum);
}

export function combinedRate(habits: Habit[], idx: LogIndex, from: ISODate, to: ISODate, today: ISODate): Rate {
  let s = 0,
    d = 0,
    m = 0;
  for (const h of habits) {
    const r = habitRate(h, idx, from, to, today);
    s += r.scheduled;
    d += r.done;
    m += r.minimum;
  }
  return rateOf(s, d, m);
}

export function categoryRates(
  habits: Habit[],
  idx: LogIndex,
  from: ISODate,
  to: ISODate,
  today: ISODate,
): { category: Categoria; rate: Rate }[] {
  const cats: Categoria[] = ['cuerpo', 'mente', 'espiritu', 'trabajo', 'relaciones'];
  return cats
    .map((category) => ({
      category,
      rate: combinedRate(
        habits.filter((h) => h.category === category),
        idx,
        from,
        to,
        today,
      ),
    }))
    .filter((c) => c.rate.scheduled > 0);
}

/** Avance de un día: cuántos tocaban y cuántos se hicieron. */
export function dayRate(habits: Habit[], idx: LogIndex, date: ISODate, today: ISODate): Rate {
  let s = 0,
    d = 0,
    m = 0;
  for (const h of habits) {
    const e = dayStatus(idx, h, date, today);
    if (!e) continue;
    s++;
    if (e !== 'miss') {
      d++;
      if (e === 'minimum') m++;
    }
  }
  return rateOf(s, d, m);
}

/** Tasa por día de la semana (1 = lunes … 7 = domingo). */
export function weekdayRates(
  habits: Habit[],
  idx: LogIndex,
  from: ISODate,
  to: ISODate,
  today: ISODate,
): Record<Weekday, Rate> {
  const acc = {} as Record<Weekday, [number, number, number]>;
  for (let w = 1; w <= 7; w++) acc[w as Weekday] = [0, 0, 0];
  const end = to < today ? to : today;
  for (const date of dateRange(from, end)) {
    const r = dayRate(habits, idx, date, today);
    const a = acc[weekday(date)];
    a[0] += r.scheduled;
    a[1] += r.done;
    a[2] += r.minimum;
  }
  const out = {} as Record<Weekday, Rate>;
  for (let w = 1; w <= 7; w++) {
    const [s, d, m] = acc[w as Weekday];
    out[w as Weekday] = rateOf(s, d, m);
  }
  return out;
}

export function bestWeekday(rates: Record<Weekday, Rate>): Weekday | null {
  let best: Weekday | null = null;
  for (let w = 1 as Weekday; w <= 7; w = (w + 1) as Weekday) {
    const r = rates[w];
    if (r.scheduled === 0) continue;
    if (best === null || r.rate > rates[best].rate) best = w;
  }
  return best;
}

/* ------------------------------------------------------------------ */
/* Rachas: "nunca fallar dos veces"                                    */
/* ------------------------------------------------------------------ */

export interface Streak {
  /** Días cumplidos en la racha actual */
  current: number;
  best: number;
  /** El último día programado se falló: si fallás el próximo, se rompe */
  atRisk: boolean;
}

/**
 * Cuenta los días programados cumplidos (completo o mínimo).
 * Un fallo suelto no rompe la racha (tampoco suma); dos fallos seguidos sí.
 */
export function streakOf(h: Habit, idx: LogIndex, today: ISODate): Streak {
  let current = 0,
    best = 0,
    prevMiss = false;
  const end = lastActiveDay(h, today);
  if (h.createdAt > end) return { current: 0, best: 0, atRisk: false };
  for (const d of dateRange(h.createdAt, end)) {
    const e = dayStatus(idx, h, d, today);
    if (!e) continue;
    if (e === 'miss') {
      if (prevMiss) current = 0;
      prevMiss = true;
    } else {
      current++;
      prevMiss = false;
      if (current > best) best = current;
    }
  }
  return { current, best, atRisk: prevMiss && current > 0 && h.frequency.kind !== 'weekly' };
}

/* ------------------------------------------------------------------ */
/* Periodos                                                            */
/* ------------------------------------------------------------------ */

export type PeriodKind = 'semana' | 'mes' | 'año';

export interface Period {
  kind: PeriodKind;
  from: ISODate;
  to: ISODate;
  label: string;
}

const monthFmt = new Intl.DateTimeFormat('es-CR', { month: 'long', year: 'numeric' });
const shortFmt = new Intl.DateTimeFormat('es-CR', { day: 'numeric', month: 'short' });

export function periodOf(kind: PeriodKind, anchor: ISODate): Period {
  const d = fromISODate(anchor);
  if (kind === 'semana') {
    const from = weekStart(anchor);
    const to = addDays(from, 6);
    return {
      kind,
      from,
      to,
      label: `${shortFmt.format(fromISODate(from))} – ${shortFmt.format(fromISODate(to))}`.replace(/\./g, ''),
    };
  }
  if (kind === 'mes') {
    const from = toISODate(new Date(d.getFullYear(), d.getMonth(), 1));
    const to = toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
    const label = monthFmt.format(d).replace(' de ', ' ');
    return { kind, from, to, label: label[0].toUpperCase() + label.slice(1) };
  }
  return { kind, from: `${d.getFullYear()}-01-01`, to: `${d.getFullYear()}-12-31`, label: String(d.getFullYear()) };
}

/** Mueve el periodo hacia atrás (-1) o adelante (+1). */
export function shiftPeriod(p: Period, dir: -1 | 1): Period {
  if (p.kind === 'semana') return periodOf('semana', addDays(p.from, 7 * dir));
  const d = fromISODate(p.from);
  if (p.kind === 'mes') return periodOf('mes', toISODate(new Date(d.getFullYear(), d.getMonth() + dir, 1)));
  return periodOf('año', `${d.getFullYear() + dir}-01-01`);
}

/**
 * El periodo anterior, cortado a la misma altura: un martes se compara con
 * lunes y martes de la semana pasada, no con la semana entera.
 */
export function previousSlice(p: Period, today: ISODate): { from: ISODate; to: ISODate } {
  const prev = shiftPeriod(p, -1);
  if (today >= p.to) return { from: prev.from, to: prev.to };
  const days = dateRange(p.from, today < p.from ? p.from : today).length;
  const cut = addDays(prev.from, days - 1);
  return { from: prev.from, to: cut < prev.to ? cut : prev.to };
}

/** Puntos para la gráfica de tendencia: días (semana/mes) o meses (año). */
export function trend(
  habits: Habit[],
  idx: LogIndex,
  p: Period,
  today: ISODate,
): { key: string; label: string; rate: Rate; future: boolean }[] {
  if (p.kind !== 'año') {
    return dateRange(p.from, p.to).map((date) => ({
      key: date,
      label: p.kind === 'semana' ? 'LKMJVSD'[weekday(date) - 1] : String(Number(date.slice(8))),
      rate: dayRate(habits, idx, date, today),
      future: date > today,
    }));
  }
  const year = Number(p.from.slice(0, 4));
  return Array.from({ length: 12 }, (_, m) => {
    const from = toISODate(new Date(year, m, 1));
    const to = toISODate(new Date(year, m + 1, 0));
    return {
      key: from,
      label: 'EFMAMJJASOND'[m],
      rate: combinedRate(habits, idx, from, to, today),
      future: from > today,
    };
  });
}
