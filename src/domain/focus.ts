import type { FocusSession, Habit, HabitLog, ISODate, Project } from '../db/types';
import { addDays, dateRange, weekStart } from './dates';
import { paceOf } from './reading';
import { studyMinutes, trackingOf } from './tracking';

export type Phase = 'focus' | 'short' | 'long';

export interface PomodoroConfig {
  focus: number;
  short: number;
  long: number;
  longEvery: number;
}

export const DEFAULT_POMODORO: PomodoroConfig = { focus: 25, short: 5, long: 15, longEvery: 4 };

/**
 * Estado del temporizador guardado en la base: así sigue corriendo aunque se
 * recargue la app o el celular la mande a segundo plano.
 */
export interface TimerState {
  phase: Phase;
  /** Pomodoros de foco terminados en este ciclo */
  cycle: number;
  running: boolean;
  /** ms epoch en que termina la fase (si corre) */
  endsAt?: number;
  /** ms que faltaban al pausar */
  remaining?: number;
  /** ms epoch en que arrancó la fase de foco (para registrar la sesión) */
  startedAt?: number;
  projectId?: string;
  /** Hábito al que se le suma el tiempo, y el tema si es estudio */
  habitId?: string;
  area?: string;
  topic?: string;
}

export type FocusTarget = Pick<TimerState, 'projectId' | 'habitId' | 'area' | 'topic'>;
export const targetOf = ({ projectId, habitId, area, topic }: TimerState): FocusTarget => ({ projectId, habitId, area, topic });

export const IDLE: TimerState = { phase: 'focus', cycle: 0, running: false };

export function phaseMs(phase: Phase, cfg: PomodoroConfig): number {
  return (phase === 'focus' ? cfg.focus : phase === 'short' ? cfg.short : cfg.long) * 60_000;
}

export function remainingMs(s: TimerState, cfg: PomodoroConfig, now: number): number {
  if (s.running && s.endsAt) return Math.max(0, s.endsAt - now);
  return s.remaining ?? phaseMs(s.phase, cfg);
}

/** Qué fase sigue al terminar la actual. */
export function nextPhase(s: TimerState, cfg: PomodoroConfig): { phase: Phase; cycle: number } {
  if (s.phase !== 'focus') return { phase: 'focus', cycle: s.cycle };
  const cycle = s.cycle + 1;
  return { phase: cycle % cfg.longEvery === 0 ? 'long' : 'short', cycle };
}

export function formatClock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/* ---------- Tiempo por actividad ---------- */

/** Cuántos minutos vale una unidad de la meta, o null si no se mide en tiempo. */
export function unitMinutes(h: Habit): number | null {
  if (trackingOf(h) !== 'simple' || !h.target) return null;
  return /^min/i.test(h.target.unit) ? 1 : /^hora/i.test(h.target.unit) ? 60 : null;
}

/** Hábitos que se pueden hacer con Focus. El entreno lleva su propio cronómetro. */
export const canFocus = (h: Habit) => ['study', 'reading'].includes(trackingOf(h)) || unitMinutes(h) !== null;

function habitMinutes(h: Habit, log: HabitLog): number {
  if (log.study) return studyMinutes(log.study);
  if (log.reading) return paceOf(log.reading).minutes;
  if (log.workout) return log.workout.minutes ?? 0;
  const per = unitMinutes(h);
  return per ? Math.round((log.value ?? (log.level === 'full' ? h.target!.value : 0)) * per) : 0;
}

export interface TimeEntry {
  date: ISODate;
  key: string;
  name: string;
  color: string;
  minutes: number;
}

/**
 * Todo el tiempo anotado, venga de Focus, de un cronómetro o escrito a mano.
 * Lo de Focus que ya se sumó a un hábito se cuenta una sola vez, en el hábito.
 */
export function timeEntries(habits: Habit[], logs: HabitLog[], sessions: FocusSession[], projects: Project[]): TimeEntry[] {
  const byId = new Map(habits.map((h) => [h.id, h]));
  const out: TimeEntry[] = [];
  for (const l of logs) {
    const h = byId.get(l.habitId);
    const minutes = h ? habitMinutes(h, l) : 0;
    if (h && minutes) out.push({ date: l.date, key: h.id, name: h.name, color: h.color, minutes });
  }
  for (const s of sessions) {
    if (s.habitId && !s.pending) continue;
    const from = s.habitId ? byId.get(s.habitId) : projects.find((p) => p.id === s.projectId);
    if (s.habitId && !from) continue;
    out.push({ date: s.date, key: from?.id ?? '', name: from?.name ?? 'Sin proyecto', color: from?.color ?? '#7d786f', minutes: s.minutes });
  }
  return out;
}

/** Suma por actividad entre dos fechas, de mayor a menor. */
export function byActivity(entries: TimeEntry[], from: ISODate, to: ISODate): Omit<TimeEntry, 'date'>[] {
  const m = new Map<string, Omit<TimeEntry, 'date'>>();
  for (const { date, ...e } of entries) {
    if (date < from || date > to) continue;
    m.set(e.key, { ...e, minutes: e.minutes + (m.get(e.key)?.minutes ?? 0) });
  }
  return [...m.values()].sort((a, b) => b.minutes - a.minutes);
}

type Dated = { date: ISODate; minutes: number };

export function minutesBetween(sessions: Dated[], from: ISODate, to: ISODate): number {
  return sessions.filter((s) => s.date >= from && s.date <= to).reduce((a, s) => a + s.minutes, 0);
}

export function focusTotals(sessions: Dated[], today: ISODate) {
  const month = today.slice(0, 7);
  return {
    today: minutesBetween(sessions, today, today),
    week: minutesBetween(sessions, weekStart(today), today),
    month: sessions.filter((s) => s.date.startsWith(month)).reduce((a, s) => a + s.minutes, 0),
  };
}

export function dailyMinutes(sessions: Dated[], today: ISODate, days = 14) {
  return dateRange(addDays(today, -(days - 1)), today).map((date) => ({
    date,
    minutes: minutesBetween(sessions, date, date),
  }));
}

/** "1 h 25 min" / "40 min" */
export function formatDuration(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}
