import type { Exercise, Habit, HabitLog, ISODate } from '../db/types';
import { addDays } from './dates';
import { ROUTINES } from './tracking';

/** Cuántos días mira cada ventana: las últimas 4 semanas contra las 4 anteriores. */
export const WINDOW = 28;
/** Menos de esto (2 %) se toma como «igual». */
const SAME = 0.02;

export type Trend = 'up' | 'flat' | 'down' | 'none';

export const trendOf = (change: number | null): Trend =>
  change === null ? 'none' : change >= SAME ? 'up' : change <= -SAME ? 'down' : 'flat';

/**
 * Fuerza de una serie: el máximo estimado para 1 repetición (fórmula de Epley).
 * Así 60 kg × 10 vale más que 60 kg × 6, y se pueden comparar días distintos.
 */
export function strengthOf(e: Exercise): number | null {
  if (!e.weight || e.weight <= 0) return null;
  const reps = e.reps && e.reps > 1 ? e.reps : 1;
  return Math.round(e.weight * (1 + (reps - 1) / 30) * 10) / 10;
}

/** El ejercicio escrito de distintas formas cuenta como uno: «Press banca» = «press  Banca». */
export const exerciseKey = (name: string) => name.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ');

/** De lo más específico a lo más general: «curl femoral» es pierna antes que «curl» sea bíceps. */
const GUESS: [RegExp, string][] = [
  [/pantorrilla|gemelo|talon/, 'pantorrilla'],
  [/curl femoral|femoral|isquio|sentadilla|prensa|zancada|desplante|cuadricep|extension de pierna|extension de cuadricep|hip thrust|glute|peso muerto|pierna|abductor|aductor|step/, 'pierna'],
  [/tricep|press frances|patada|fondo|rompecraneo|copa/, 'triceps'],
  [/bicep|curl|martillo|predicador/, 'biceps'],
  [/posterior|face pull|pajaro|reverse fly|vuelo invertido/, 'hombro-posterior'],
  [/lateral/, 'hombro-lateral'],
  [/militar|frontal|arnold|hombro/, 'hombro-frontal'],
  [/remo|jalon|dominada|pull|espalda|dorsal|pullover|encogimiento|trapecio/, 'espalda'],
  [/banca|pecho|apertura|fly|cruce|pec deck|press inclinado|press declinado|flexion|lagartija|push/, 'pecho'],
  [/abdom|crunch|plancha|oblicuo|rueda|elevacion de piernas/, 'abdomen'],
];

/** A qué músculo va un ejercicio: lo que elegiste, o lo que dice el nombre, o el primero del día. */
export function muscleOf(name: string, chosen: Record<string, string>, dayMuscles: string[] = []): string | null {
  const k = exerciseKey(name);
  if (chosen[k]) return chosen[k];
  for (const [re, m] of GUESS) if (re.test(k)) return m;
  return dayMuscles[0] ?? null;
}

export interface Session {
  date: ISODate;
  routine: string;
  /** La mejor serie del día */
  best: Exercise;
  strength: number;
}

export interface ExerciseTrend {
  key: string;
  name: string;
  muscle: string | null;
  routine: string;
  sessions: Session[];
  /** Mejor fuerza en las últimas 4 semanas y en las 4 anteriores */
  now: number | null;
  before: number | null;
  change: number | null;
  trend: Trend;
}

/** Todos los ejercicios con peso que anotaste, con su historia y cómo vienen. */
export function exerciseTrends(logs: HabitLog[], today: ISODate, chosen: Record<string, string> = {}): ExerciseTrend[] {
  const from = addDays(today, -(WINDOW - 1));
  const prevFrom = addDays(from, -WINDOW);
  const map = new Map<string, { name: string; dayMuscles: string[]; routines: Map<string, number>; sessions: Map<ISODate, Session> }>();

  for (const l of [...logs].sort((a, b) => a.date.localeCompare(b.date))) {
    if (!l.workout || l.level === 'fail' || l.date > today) continue;
    for (const e of l.workout.exercises) {
      const s = strengthOf(e);
      if (s === null || !e.name.trim()) continue;
      const key = exerciseKey(e.name);
      const x = map.get(key) ?? { name: e.name.trim(), dayMuscles: l.workout.muscles, routines: new Map(), sessions: new Map() };
      x.name = e.name.trim();
      x.routines.set(l.workout.routine, (x.routines.get(l.workout.routine) ?? 0) + 1);
      const prev = x.sessions.get(l.date);
      if (!prev || s > prev.strength) x.sessions.set(l.date, { date: l.date, routine: l.workout.routine, best: e, strength: s });
      map.set(key, x);
    }
  }

  return [...map.entries()]
    .map(([key, x]) => {
      const sessions = [...x.sessions.values()];
      const best = (a: ISODate, b: ISODate) => {
        const v = sessions.filter((s) => s.date >= a && s.date <= b).map((s) => s.strength);
        return v.length ? Math.max(...v) : null;
      };
      let now = best(from, today);
      let before = best(prevFrom, addDays(from, -1));
      if (before === null && now !== null) {
        const older = sessions.filter((s) => s.date < from);
        // Hace mucho que no lo hacías: contra la última vez que lo hiciste.
        if (older.length) before = older.at(-1)!.strength;
        // Recién empezaste: tu último día contra el primero.
        else if (sessions.length > 1) {
          before = sessions[0].strength;
          now = sessions.at(-1)!.strength;
        }
      }
      const change = now !== null && before ? (now - before) / before : null;
      const routine = [...x.routines.entries()].sort((a, b) => b[1] - a[1])[0][0];
      return { key, name: x.name, muscle: muscleOf(x.name, chosen, x.dayMuscles), routine, sessions, now, before, change, trend: trendOf(change) };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

export interface MuscleState {
  change: number | null;
  trend: Trend;
  /** Ejercicios que cuentan */
  count: number;
  /** Texto corto para el abdomen, que se mide con su hábito */
  note?: string;
}

/** Cómo viene cada músculo: el promedio de cómo vienen sus ejercicios. */
export function muscleStates(trends: ExerciseTrend[]): Record<string, MuscleState> {
  const out: Record<string, MuscleState> = {};
  const by = new Map<string, number[]>();
  for (const t of trends) if (t.muscle && t.change !== null) by.set(t.muscle, [...(by.get(t.muscle) ?? []), t.change]);
  for (const [m, xs] of by) {
    const change = avg(xs);
    out[m] = { change, trend: trendOf(change), count: xs.length };
  }
  return out;
}

/** El abdomen se mide por constancia: cuántas de las veces que tocaban lo hiciste. */
export function absState(habit: Habit | undefined, logs: HabitLog[], today: ISODate): MuscleState | undefined {
  if (!habit) return undefined;
  const from = addDays(today, -(WINDOW - 1));
  const done = logs.filter((l) => l.habitId === habit.id && l.date >= from && l.date <= today && l.level !== 'fail').length;
  const per = habit.frequency.kind === 'weekly' ? habit.frequency.times : habit.frequency.kind === 'days' ? habit.frequency.days.length : 7;
  const due = Math.max(1, Math.round((per * WINDOW) / 7));
  const rate = done / due;
  const trend: Trend = done === 0 ? 'down' : rate >= 0.8 ? 'up' : rate >= 0.5 ? 'flat' : 'down';
  return { change: null, trend, count: done, note: `${done} de ${due}` };
}

export interface RoutineSummary {
  id: string;
  label: string;
  /** Días de esta rutina en las últimas 4 semanas */
  sessions: number;
  change: number | null;
  trend: Trend;
  exercises: ExerciseTrend[];
}

/** Pecho, espalda, pierna: cuántas veces fuiste y cuánto subiste en fuerza. */
export function routineSummaries(trends: ExerciseTrend[], logs: HabitLog[], today: ISODate): RoutineSummary[] {
  const from = addDays(today, -(WINDOW - 1));
  return ROUTINES.slice(0, 3).map(({ id, label }) => {
    const exercises = trends.filter((t) => t.routine === id);
    const change = avg(exercises.filter((t) => t.change !== null).map((t) => t.change!));
    const sessions = new Set(logs.filter((l) => l.workout?.routine === id && l.level !== 'fail' && l.date >= from && l.date <= today).map((l) => l.date)).size;
    return { id, label, sessions, change, trend: trendOf(change), exercises };
  });
}
