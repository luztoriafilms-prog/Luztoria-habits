import type { Exercise, Habit, HabitLog, ISODate } from '../db/types';
import { formatInt, formatNumber } from './format';

/* ---------- Rutina de entreno ---------- */

export const MUSCLES: { id: string; label: string }[] = [
  { id: 'pecho', label: 'Pecho' },
  { id: 'triceps', label: 'Tríceps' },
  { id: 'espalda', label: 'Espalda' },
  { id: 'biceps', label: 'Bíceps' },
  { id: 'hombro-frontal', label: 'Hombro frontal' },
  { id: 'hombro-lateral', label: 'Hombro lateral' },
  { id: 'hombro-posterior', label: 'Hombro posterior' },
  { id: 'pierna', label: 'Pierna' },
  { id: 'pantorrilla', label: 'Pantorrilla' },
  { id: 'abdomen', label: 'Abdomen' },
  { id: 'cardio', label: 'Cardio' },
];

export interface Routine {
  id: string;
  label: string;
  muscles: string[];
  tip?: string;
}

/** Los tres días rotan en orden; «En casa» y «Otro» no mueven la rotación. */
export const ROUTINES: Routine[] = [
  { id: 'pecho-triceps', label: 'Pecho y tríceps', muscles: ['pecho', 'triceps', 'hombro-frontal'], tip: 'Sumale 2 ejercicios de hombro frontal.' },
  { id: 'espalda-biceps', label: 'Espalda y bíceps', muscles: ['espalda', 'biceps', 'hombro-lateral'], tip: 'Sumale 2 ejercicios de hombro lateral.' },
  { id: 'pierna', label: 'Pierna y pantorrilla', muscles: ['pierna', 'pantorrilla', 'hombro-posterior'], tip: 'Sumale hombro posterior.' },
  { id: 'casa', label: 'En casa', muscles: [], tip: 'Lo que pudiste también cuenta.' },
  { id: 'otro', label: 'Otro', muscles: [] },
];
const ROTATION = ROUTINES.slice(0, 3).map((r) => r.id);

export const routineLabel = (id: string) => ROUTINES.find((r) => r.id === id)?.label ?? 'Entreno';
export const muscleLabel = (id: string) => MUSCLES.find((m) => m.id === id)?.label ?? id;

/** La rutina que sigue, según el último entreno de la rotación antes de `date`. */
export function nextRoutine(logs: HabitLog[], date: ISODate): string {
  const last = logs
    .filter((l) => l.date < date && l.workout && ROTATION.includes(l.workout.routine))
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!last) return ROTATION[0];
  return ROTATION[(ROTATION.indexOf(last.workout!.routine) + 1) % ROTATION.length];
}

export const totalReps = (exercises: Exercise[]) => exercises.reduce((s, e) => s + (e.sets ?? 1) * (e.reps ?? 0), 0);

/* ---------- Cantidades ---------- */

export const isWorkout = (h: Pick<Habit, 'tracking' | 'icon'>) => (h.tracking ? h.tracking === 'workout' : h.icon === 'dumbbell');
/** ¿Se le puede anotar una cantidad o un entreno? */
export const isTracked = (h: Habit) => isWorkout(h) || !!h.target;
export const unitOf = (h: Habit) => (isWorkout(h) ? 'minutos' : (h.target?.unit ?? 'veces'));

export function formatQty(n: number): string {
  return Number.isInteger(n) ? formatInt(n) : formatNumber(n, Number.isInteger(n * 10) ? 1 : 2);
}

/** "1 página", "10 páginas" */
export function withUnit(n: number, unit: string): string {
  const u = n === 1 ? unit.replace(/iones$/, 'ión').replace(/ces$/, 'z').replace(/s$/, '') : unit;
  return `${formatQty(n)} ${u}`;
}

/**
 * Cantidad real de un día, o null si no se anotó. Una marca completa sin
 * cantidad vale la meta (salvo entrenos: ahí no se inventa la duración).
 */
export function amountOf(h: Habit, log: HabitLog): number | null {
  if (isWorkout(h)) return log.workout?.minutes ?? null;
  return log.value ?? (log.level === 'full' && h.target ? h.target.value : null);
}

/** ¿Hay algo anotado que se perdería al desmarcar con un toque? */
export function hasDetail(h: Habit, log: HabitLog): boolean {
  return !!log.workout || !!log.note || (log.value !== undefined && log.value !== h.target?.value);
}

/** Cantidad sugerida por el texto de la versión mínima: "Leer 1 página" → 1 */
export function minimumAmount(h: Habit): number | null {
  const m = h.minimum.match(/\d+/);
  if (!m || !h.target) return null;
  const stem = h.target.unit.toLowerCase().slice(0, 4);
  return h.minimum.toLowerCase().includes(stem) ? Number(m[0]) : null;
}

export interface Totals {
  total: number;
  days: number;
  minimum: number;
  /** Días que tienen cantidad anotada */
  measured: number;
  average: number;
}

/** Suma de un hábito entre dos fechas (inclusivas). */
export function totals(h: Habit, logs: HabitLog[], from: ISODate, to: ISODate): Totals {
  const t: Totals = { total: 0, days: 0, minimum: 0, measured: 0, average: 0 };
  for (const l of logs) {
    if (l.habitId !== h.id || l.date < from || l.date > to) continue;
    t.days++;
    if (l.level === 'minimum') t.minimum++;
    const n = amountOf(h, l);
    if (n === null) continue;
    t.measured++;
    t.total += n;
  }
  t.average = t.measured ? t.total / t.measured : 0;
  return t;
}

/** Cuánto te demora cada rutina, en promedio. */
export function routineTimes(logs: HabitLog[]): { id: string; times: number; avg: number | null }[] {
  return ROUTINES.map(({ id }) => {
    const all = logs.filter((l) => l.workout?.routine === id);
    const timed = all.filter((l) => l.workout!.minutes);
    return { id, times: all.length, avg: timed.length ? timed.reduce((s, l) => s + l.workout!.minutes!, 0) / timed.length : null };
  }).filter((r) => r.times > 0);
}
