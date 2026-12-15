import type { FocusSession, ISODate } from '../db/types';
import { addDays, dateRange, weekStart } from './dates';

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
}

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

export function minutesBetween(sessions: FocusSession[], from: ISODate, to: ISODate): number {
  return sessions.filter((s) => s.date >= from && s.date <= to).reduce((a, s) => a + s.minutes, 0);
}

export function focusTotals(sessions: FocusSession[], today: ISODate) {
  const month = today.slice(0, 7);
  return {
    today: minutesBetween(sessions, today, today),
    week: minutesBetween(sessions, weekStart(today), today),
    month: sessions.filter((s) => s.date.startsWith(month)).reduce((a, s) => a + s.minutes, 0),
  };
}

export function dailyMinutes(sessions: FocusSession[], today: ISODate, days = 14) {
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
