import type { FocusSession, Habit, HabitLog, ISODate, JournalEntry, Transaction, WeeklyReview } from '../db/types';
import { addDays, weekday, weekStart } from './dates';
import { amountIn } from './finance';
import { combinedRate, habitRate, indexLogs } from './stats';

export type WeekSummary = WeeklyReview['summary'];

export function weekSummary(
  start: ISODate,
  today: ISODate,
  data: { habits: Habit[]; logs: HabitLog[]; sessions: FocusSession[]; journal: JournalEntry[]; txs: Transaction[] },
): WeekSummary {
  const end = addDays(start, 6);
  const idx = indexLogs(data.logs);
  const perHabit = data.habits
    .map((h) => ({ h, r: habitRate(h, idx, start, end, today) }))
    .filter((x) => x.r.scheduled > 0)
    .map(({ h, r }) => ({ habitId: h.id, name: h.name, rate: r.rate }));
  const inWeek = (d: ISODate) => d >= start && d <= end;
  const moods = data.journal.filter((j) => inWeek(j.date) && j.mood).map((j) => j.mood!);
  const txs = data.txs.filter((t) => inWeek(t.date));
  const sum = (type: Transaction['type']) => txs.filter((t) => t.type === type).reduce((a, t) => a + amountIn(t, 'CRC'), 0);
  return {
    habitRate: combinedRate(data.habits, idx, start, end, today).rate,
    perHabit,
    focusMinutes: data.sessions.filter((s) => inWeek(s.date)).reduce((a, s) => a + s.minutes, 0),
    moodAvg: moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : undefined,
    incomeCRC: sum('ingreso'),
    expenseCRC: sum('gasto'),
  };
}

/**
 * Qué semana toca revisar hoy: el domingo, la semana en curso; de lunes a
 * miércoles, la que acaba de terminar si quedó sin revisar. Si no, ninguna.
 */
export function reviewDue(today: ISODate, reviewed: (weekStart: ISODate) => boolean): ISODate | null {
  const wd = weekday(today);
  if (wd === 7) return reviewed(weekStart(today)) ? null : weekStart(today);
  if (wd <= 3) {
    const prev = addDays(weekStart(today), -7);
    return reviewed(prev) ? null : prev;
  }
  return null;
}

/** "8 – 14 dic" */
export function weekLabel(start: ISODate): string {
  const end = addDays(start, 6);
  const m = (d: ISODate) =>
    new Intl.DateTimeFormat('es-CR', { month: 'short' }).format(new Date(`${d}T12:00:00`)).replace('.', '');
  const day = (d: ISODate) => Number(d.slice(8));
  return m(start) === m(end) ? `${day(start)} – ${day(end)} ${m(end)}` : `${day(start)} ${m(start)} – ${day(end)} ${m(end)}`;
}
