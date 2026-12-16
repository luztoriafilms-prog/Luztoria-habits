import { db } from './schema';
import { saveLog } from './actions';
import type { FocusSession, Habit } from './types';
import { livedDay } from '../domain/dates';
import { unitMinutes, type TimerState } from '../domain/focus';
import { amountOf, studyMinutes, trackingOf } from '../domain/tracking';

/**
 * Guarda los minutos de un pomodoro y los suma al hábito elegido. La lectura
 * queda pendiente: falta saber las páginas. Devuelve el hábito sumado.
 */
export async function recordFocus(state: TimerState, minutes: number, planned: number, completed: boolean): Promise<Habit | null> {
  if (minutes < 1) return null;
  const startedAt = state.startedAt ?? Date.now() - minutes * 60_000;
  const date = livedDay(new Date(startedAt));
  const id = crypto.randomUUID();
  return db.transaction('rw', [db.focusSessions, db.habits, db.habitLogs, db.tombstones], async () => {
    const habit = state.habitId ? await db.habits.get(state.habitId) : undefined;
    const kind = habit && trackingOf(habit);
    const session: FocusSession = { id, date, startedAt, minutes, planned, completed, updatedAt: Date.now() };
    if (habit) session.habitId = habit.id;
    else if (state.projectId) session.projectId = state.projectId;
    if (kind === 'reading') session.pending = true;
    await db.focusSessions.add(session);
    if (!habit || kind === 'reading') return habit ?? null;

    const log = await db.habitLogs.get([habit.id, date]);
    const base = { ...log, habitId: habit.id, date };
    if (kind === 'study') {
      const study = [...(log?.study ?? []), { id, area: state.area ?? 'General', topic: state.topic ?? 'Estudio', minutes }];
      await saveLog({ ...base, study, level: studyMinutes(study) >= (habit.target?.value ?? 1) ? 'full' : 'minimum' });
    } else {
      const per = unitMinutes(habit);
      if (!per) return habit;
      const value = Math.round((((log && amountOf(habit, log)) ?? 0) + minutes / per) * 100) / 100;
      await saveLog({ ...base, value, level: value >= habit.target!.value ? 'full' : 'minimum' });
    }
    return habit;
  });
}

const isPending = (habitId: string) => (s: FocusSession) => !!s.pending && s.habitId === habitId;

/** Minutos de lectura en Focus a los que les faltan las páginas. */
export async function pendingMinutes(habitId: string, date: string): Promise<number> {
  const list = await db.focusSessions.where('date').equals(date).filter(isPending(habitId)).toArray();
  return list.reduce((a, s) => a + s.minutes, 0);
}

export async function clearPending(habitId: string, date: string): Promise<void> {
  await db.focusSessions.where('date').equals(date).filter(isPending(habitId)).modify((s) => {
    delete s.pending;
    s.updatedAt = Date.now();
  });
}
