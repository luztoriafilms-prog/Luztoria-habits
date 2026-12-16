import type { CheckItem, Exercise, Habit, HabitLog, ISODate, LogLevel, SleepPlan, StudySession, Tracking } from '../db/types';
import { itemsOn } from './gaps';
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

export const trackingOf = (h: Pick<Habit, 'tracking' | 'icon'>): Tracking =>
  h.tracking ?? (h.icon === 'dumbbell' ? 'workout' : 'simple');
export const isWorkout = (h: Pick<Habit, 'tracking' | 'icon'>) => trackingOf(h) === 'workout';
/** ¿Se le puede anotar una cantidad o un entreno? */
export const isTracked = (h: Habit) => trackingOf(h) !== 'simple' || !!h.target;
export function unitOf(h: Habit): string {
  const k = trackingOf(h);
  if (k === 'workout' || k === 'study') return 'minutos';
  if (k === 'sleep') return 'horas';
  if (k === 'reading') return 'páginas';
  if (k === 'checklist') return 'marcadas';
  return h.target?.unit ?? 'veces';
}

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
  switch (trackingOf(h)) {
    case 'workout':
      return log.workout?.minutes ?? null;
    case 'study':
      return log.study ? studyMinutes(log.study) : null;
    case 'sleep':
      return log.sleep ? Math.round(sleepMinutes(log.sleep) / 6) / 10 : null;
    case 'checklist':
      return checkedOf(h, log).length;
  }
  if (log.reading) return log.reading.reduce((a, s) => a + s.to - s.from + 1, 0);
  return log.value ?? (log.level === 'full' && h.target ? h.target.value : null);
}

/** ¿Hay algo anotado que se perdería al desmarcar con un toque? */
export function hasDetail(h: Habit, log: HabitLog): boolean {
  return !!log.workout || !!log.study?.length || !!log.reading?.length || !!log.sleep || !!log.note || (log.value !== undefined && log.value !== h.target?.value);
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
    // Una noche mala no es un día logrado, pero sí cuenta en el promedio de horas.
    if (l.level !== 'fail') t.days++;
    if (l.level === 'minimum') t.minimum++;
    const n = amountOf(h, l);
    if (n === null) continue;
    t.measured++;
    t.total += n;
  }
  t.average = t.measured ? t.total / t.measured : 0;
  return t;
}

/* ---------- Estudio ---------- */

export const studyMinutes = (s: StudySession[]) => s.reduce((a, x) => a + x.minutes, 0);

/** Minutos por área y tema entre dos fechas, de mayor a menor. */
export function studyBreakdown(logs: HabitLog[], from: ISODate, to: ISODate) {
  const areas = new Map<string, Map<string, number>>();
  for (const l of logs) {
    if (l.date < from || l.date > to) continue;
    for (const s of l.study ?? []) {
      const topics = areas.get(s.area) ?? new Map<string, number>();
      topics.set(s.topic, (topics.get(s.topic) ?? 0) + s.minutes);
      areas.set(s.area, topics);
    }
  }
  const desc = (a: { minutes: number }, b: { minutes: number }) => b.minutes - a.minutes;
  return [...areas]
    .map(([name, t]) => {
      const topics = [...t].map(([topic, minutes]) => ({ name: topic, minutes })).sort(desc);
      return { name, minutes: topics.reduce((a, x) => a + x.minutes, 0), topics };
    })
    .sort(desc);
}

/* ---------- Listas con hora ---------- */

const slug = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** "07:00 Vitamina C (con el desayuno)", una por línea */
export function parseItems(text: string): CheckItem[] {
  const seen = new Set<string>();
  return text
    .split('\n')
    .map((line) => line.trim().match(/^(?:(\d{1,2}):(\d{2})\s+)?(.+?)(?:\s*\(([^)]*)\))?$/))
    .filter((m) => !!m)
    .map((m) => {
      const item: CheckItem = { id: slug(m[3]), name: m[3] };
      if (m[1] && Number(m[1]) < 24 && Number(m[2]) < 60) item.time = `${m[1].padStart(2, '0')}:${m[2]}`;
      if (m[4]) item.hint = m[4];
      // Dos veces lo mismo en el día: la hora las distingue.
      if (seen.has(item.id)) item.id += `-${(item.time ?? String(seen.size)).replace(':', '')}`;
      seen.add(item.id);
      return item;
    });
}
/** Lo marcado que sigue en la lista. Un día completo sin detalle vale todo. */
export function checkedOf(h: Habit, log?: HabitLog): string[] {
  if (!log) return [];
  const ids = itemsOn(h, log.date).map((i) => i.id);
  if (!log.checked) return log.level === 'full' ? ids : [];
  return ids.filter((id) => log.checked!.includes(id));
}

/** "07:00" → "7:00 a. m." */
export function formatTime(t: string): string {
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

/* ---------- Sueño ---------- */

const mins = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
/** Hora de acostarse en minutos seguidos: la madrugada va después de la noche. */
const bedMins = (t: string) => (mins(t) < 15 * 60 ? mins(t) + 1440 : mins(t));

export function sleepMinutes(s: { bed: string; wake: string }): number {
  return (mins(s.wake) - mins(s.bed) + 1440) % 1440;
}
export function formatHours(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/**
 * Verde: a la hora y suficientes horas. Amarillo: solo una de las dos.
 * Rojo: ninguna.
 */
export function sleepLevel(plan: SleepPlan, s: { bed: string; wake: string }): LogLevel {
  const onTime = bedMins(s.bed) <= bedMins(plan.latest);
  const enough = sleepMinutes(s) >= plan.minHours * 60;
  return onTime && enough ? 'full' : onTime || enough ? 'minimum' : 'fail';
}

export const clockOf = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export interface NightView {
  /** Hora en que tocó «Me acuesto» esta noche */
  inBed: string | null;
  /** Minutos que faltan para acostarse, y para el límite (negativo: ya pasó) */
  toBed: number;
  toLatest: number;
  /** Lo que dormiría: desde que se acostó, o desde ahora */
  sleep: number;
  /** De ahora a la hora de levantarse */
  left: number;
  /** Parte de la noche planeada que se fue sin dormir, de 0 a 1 */
  lost: number;
}

/**
 * ¿La hora de «Me acuesto» es de la noche que termina en `date`? Cada noche va
 * de mediodía a mediodía y se anota en el día en que te levantás.
 */
export function bedtimeFor(date: ISODate, start: number | null): string | null {
  const noon = new Date(`${date}T12:00:00`).getTime();
  return start && start > noon - 86_400_000 && start < noon ? clockOf(new Date(start)) : null;
}

/** Cómo va la noche según el reloj. Null de día: desde la hora de levantarse hasta una hora antes de dormir. */
export function nightView(plan: SleepPlan, now: Date, start: number | null): NightView | null {
  // Minutos desde el mediodía, para que la madrugada siga a la noche.
  const of = (t: string) => (mins(t) + 720) % 1440;
  const n = of(clockOf(now));
  if (n < of(plan.bed) - 60 || n >= of(plan.wake)) return null;
  // El reloj de la pantalla va por minutos: un toque recién hecho puede quedar un poco adelante.
  const ago = start === null ? null : now.getTime() - start;
  const tonight = ago !== null && ago > -120_000 && ago <= n * 60_000;
  const inBed = tonight ? clockOf(new Date(start!)) : null;
  const from = inBed ? of(inBed) : n;
  const night = of(plan.wake) - of(plan.bed);
  return {
    inBed,
    toBed: of(plan.bed) - n,
    toLatest: of(plan.latest) - n,
    sleep: of(plan.wake) - from,
    left: of(plan.wake) - Math.max(n, from),
    lost: Math.min(1, Math.max(0, (from - of(plan.bed)) / night)),
  };
}

/** Cuánto te demora cada rutina, en promedio. */
export function routineTimes(logs: HabitLog[]): { id: string; times: number; avg: number | null }[] {
  return ROUTINES.map(({ id }) => {
    const all = logs.filter((l) => l.workout?.routine === id);
    const timed = all.filter((l) => l.workout!.minutes);
    return { id, times: all.length, avg: timed.length ? timed.reduce((s, l) => s + l.workout!.minutes!, 0) / timed.length : null };
  }).filter((r) => r.times > 0);
}
