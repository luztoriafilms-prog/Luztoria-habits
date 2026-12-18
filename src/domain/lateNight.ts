import type { Habit, HabitLog, ISODate } from '../db/types';
import { DAY_CLOSES } from './dates';
import { trackingOf } from './tracking';

/** 'HH:MM' entre las 12 y las 3 a. m.: cuenta para el día anterior. */
export const isLateClock = (time?: string): boolean => !!time && Number(time.slice(0, 2)) < DAY_CLOSES;

/** Lo hiciste pasada la medianoche (el sueño no cuenta: su hora es otra cosa). */
export const isLateNight = (log?: HabitLog, habit?: Habit): boolean =>
  !!log && log.level !== 'fail' && isLateClock(log.doneAt) && (!habit || trackingOf(habit) !== 'sleep');

export interface LateNights {
  /** Días distintos en que algo quedó para la madrugada */
  nights: number;
  total: number;
  byHabit: { habit: Habit; count: number; last: ISODate }[];
}

/** Qué hábitos terminaste de madrugada entre dos fechas, el que más se repite primero. */
export function lateNights(habits: Habit[], logs: HabitLog[], from: ISODate, to: ISODate): LateNights {
  const byId = new Map(habits.map((h) => [h.id, h]));
  const nights = new Set<ISODate>();
  const count = new Map<string, { habit: Habit; count: number; last: ISODate }>();
  for (const l of logs) {
    const habit = byId.get(l.habitId);
    if (!habit || l.date < from || l.date > to || !isLateNight(l, habit)) continue;
    nights.add(l.date);
    const c = count.get(habit.id) ?? { habit, count: 0, last: l.date };
    c.count++;
    if (l.date > c.last) c.last = l.date;
    count.set(habit.id, c);
  }
  const byHabit = [...count.values()].sort((a, b) => b.count - a.count || b.last.localeCompare(a.last));
  return { nights: nights.size, total: byHabit.reduce((s, x) => s + x.count, 0), byHabit };
}
