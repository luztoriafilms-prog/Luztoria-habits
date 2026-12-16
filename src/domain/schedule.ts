import type { Frequency, Habit, HabitLog, ISODate } from '../db/types';
import { WEEKDAY_NAME, weekday } from './dates';

/** ¿Le toca a este hábito el día `date`? */
export function isScheduled(freq: Frequency, date: ISODate): boolean {
  // Las semanales pueden hacerse cualquier día; cuándo cuentan como fallo se ve en stats.
  if (freq.kind !== 'days') return true;
  return freq.days.includes(weekday(date));
}

/** Hábitos activos que tocan en `date` y ya existían ese día. */
export function habitsForDay(habits: Habit[], date: ISODate): Habit[] {
  return habits
    .filter((h) => !h.archived && h.createdAt <= date && isScheduled(h.frequency, date))
    .sort((a, b) => a.order - b.order);
}

/**
 * Avance del día de 0 a 1. La versión mínima cuenta como cumplido:
 * lo importante es no romper la cadena.
 */
export function dayProgress(habits: Habit[], logs: HabitLog[]): number {
  if (habits.length === 0) return 0;
  const ids = new Set(habits.map((h) => h.id));
  const done = logs.filter((l) => ids.has(l.habitId) && l.level !== 'fail').length;
  return done / habits.length;
}

export function describeFrequency(freq: Frequency): string {
  if (freq.kind === 'daily') return 'Todos los días';
  if (freq.kind === 'weekly') return freq.times === 1 ? '1 vez por semana' : `${freq.times} veces por semana`;
  const days = [...freq.days].sort();
  if (days.length === 7) return 'Todos los días';
  if (days.join() === '1,2,3,4,5') return 'Entre semana';
  if (days.join() === '6,7') return 'Fines de semana';
  return days.map((d) => WEEKDAY_NAME[d].slice(0, 3)).join(' · ');
}
