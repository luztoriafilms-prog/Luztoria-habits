import { db } from './schema';
import type { Habit, HabitLog, ISODate, LogLevel, Setting } from './types';
import { addDays, livedDay } from '../domain/dates';
import { itemsOn, setGap } from '../domain/gaps';
import { checkedOf, clockOf } from '../domain/tracking';

/** Hora elegida en la hoja antes de que exista la marca: se usa al guardarla, si es pronto. */
const pendingDone = new Map<string, { time: string; at: number }>();
const takePending = (key: string): string | undefined => {
  const p = pendingDone.get(key);
  pendingDone.delete(key);
  return p && Date.now() - p.at < 30 * 60 * 1000 ? p.time : undefined;
};
/** Si lo marcás en el día que estás viviendo, la hora es ahora (pasada la medianoche, de madrugada). */
const nowIfToday = (date: ISODate): string | undefined => (date === livedDay() ? clockOf(new Date()) : undefined);

/** Cambia a qué hora lo hiciste. Sin hora, se quita. */
export async function setDoneAt(habitId: string, date: ISODate, time?: string): Promise<void> {
  const key = `${habitId}|${date}`;
  await db.transaction('rw', db.habitLogs, async () => {
    const prev = await db.habitLogs.get([habitId, date]);
    if (!prev) {
      if (time) pendingDone.set(key, { time, at: Date.now() });
      else pendingDone.delete(key);
      return;
    }
    const next: HabitLog = { ...prev, updatedAt: Date.now() };
    if (time) next.doneAt = time;
    else delete next.doneAt;
    await db.habitLogs.put(next);
  });
}

async function tombstone(table: string, key: string) {
  await db.tombstones.put({ id: `${table}|${key}`, table, key, deletedAt: Date.now() });
}

/**
 * Marca un hábito en una fecha. Si ya estaba con ese mismo nivel, lo desmarca.
 * Devuelve el nivel resultante (o null si quedó sin marcar).
 */
export async function toggleLog(
  habitId: string,
  date: ISODate,
  level: LogLevel,
  value?: number,
): Promise<LogLevel | null> {
  return db.transaction('rw', [db.habitLogs, db.tombstones], async () => {
    const current = await db.habitLogs.get([habitId, date]);
    if (current?.level === level) {
      await db.habitLogs.delete([habitId, date]);
      await tombstone('habitLogs', `${habitId}|${date}`);
      return null;
    }
    const log: HabitLog = { habitId, date, level, updatedAt: Date.now() };
    if (value !== undefined) log.value = value;
    const doneAt = takePending(`${habitId}|${date}`) ?? current?.doneAt ?? nowIfToday(date);
    if (doneAt) log.doneAt = doneAt;
    await db.habitLogs.put(log);
    await db.tombstones.delete(`habitLogs|${habitId}|${date}`);
    return level;
  });
}

/** Guarda el detalle de un día: cantidad, nota o entrenamiento. */
export async function saveLog(log: Omit<HabitLog, 'updatedAt'>): Promise<void> {
  await db.transaction('rw', [db.habitLogs, db.tombstones], async () => {
    const next: HabitLog = { ...log, updatedAt: Date.now() };
    // La hora se queda la primera vez que lo marcaste, aunque después cambiés lo anotado.
    if (!('doneAt' in log)) {
      const prev = await db.habitLogs.get([log.habitId, log.date]);
      const doneAt = takePending(`${log.habitId}|${log.date}`) ?? prev?.doneAt ?? (log.sleep ? undefined : nowIfToday(log.date));
      if (doneAt) next.doneAt = doneAt;
    }
    if (!next.doneAt) delete next.doneAt;
    await db.habitLogs.put(next);
    await db.tombstones.delete(`habitLogs|${log.habitId}|${log.date}`);
  });
}

export async function removeLog(habitId: string, date: ISODate): Promise<void> {
  await db.transaction('rw', [db.habitLogs, db.tombstones], async () => {
    await db.habitLogs.delete([habitId, date]);
    await tombstone('habitLogs', `${habitId}|${date}`);
  });
}

/** Marca o desmarca una cosa de la lista. Todo = completo, algo = mínimo, nada = sin marca. */
export async function setChecked(habit: Habit, date: ISODate, ids: string[], times?: Record<string, string>): Promise<void> {
  if (!ids.length) return removeLog(habit.id, date);
  const prev = await db.habitLogs.get([habit.id, date]);
  const all = itemsOn(habit, date).every((i) => ids.includes(i.id));
  // Cada cosa guarda a qué hora la marcaste: la que elegiste, la que ya tenía, o ahora si es hoy.
  const now = nowIfToday(date);
  const at: Record<string, string> = {};
  for (const id of ids) {
    const t = times?.[id] ?? prev?.checkedAt?.[id] ?? now;
    if (t) at[id] = t;
  }
  const next: Omit<HabitLog, 'updatedAt'> = { ...prev, habitId: habit.id, date, level: all ? 'full' : 'minimum', checked: ids, checkedAt: at };
  if (!Object.keys(at).length) delete next.checkedAt;
  await saveLog(next);
}

/** Cambia a qué hora hiciste una cosa de la lista. Si no estaba marcada, la marca con esa hora. */
export async function setItemTime(habit: Habit, date: ISODate, itemId: string, time?: string): Promise<void> {
  const prev = await db.habitLogs.get([habit.id, date]);
  const checked = checkedOf(habit, prev);
  if (!checked.includes(itemId)) {
    if (time) await setChecked(habit, date, [...checked, itemId], { [itemId]: time });
    return;
  }
  const at = { ...prev?.checkedAt };
  if (time) at[itemId] = time;
  else delete at[itemId];
  const next: Omit<HabitLog, 'updatedAt'> = { ...prev!, checkedAt: at };
  if (!Object.keys(at).length) delete next.checkedAt;
  await saveLog(next);
}

/**
 * «No tengo» en una cosa de la lista. Desde ayer o hoy, sigue faltando hasta
 * que digás que ya hay; en un día más viejo corrige solo ese día.
 */
export async function setOutOfStock(habitId: string, itemId: string, date: ISODate, out: boolean): Promise<void> {
  const onward = date >= addDays(livedDay(), -1);
  await db.transaction('rw', [db.habits, db.habitLogs, db.tombstones], async () => {
    const habit = await db.habits.get(habitId);
    if (!habit) return;
    const items = (habit.items ?? []).map((i) => {
      if (i.id !== itemId) return i;
      const { gaps, ...rest } = i;
      const next = setGap(gaps ?? [], date, out, onward);
      return next.length ? { ...rest, gaps: next } : rest;
    });
    const updated: Habit = { ...habit, items, updatedAt: Date.now() };
    await db.habits.put(updated);
    // Lo que ya estaba marcado se vuelve a calificar con lo que sí había.
    const logs = await db.habitLogs.where('habitId').equals(habitId).toArray();
    for (const l of logs) if (onward ? l.date >= date : l.date === date) await setChecked(updated, l.date, checkedOf(out ? updated : habit, l));
  });
}

export type HabitDraft = Omit<Habit, 'id' | 'readingReady' | 'order' | 'archived' | 'createdAt' | 'updatedAt'>;

export async function createHabit(draft: HabitDraft): Promise<string> {
  const last = await db.habits.orderBy('order').last();
  const id = crypto.randomUUID();
  await db.habits.add({
    ...draft,
    id,
    order: (last?.order ?? -1) + 1,
    archived: 0,
    createdAt: livedDay(),
    updatedAt: Date.now(),
  });
  return id;
}

export async function updateHabit(id: string, draft: HabitDraft): Promise<void> {
  const current = await db.habits.get(id);
  if (!current) return;
  // put (no update) para que los campos opcionales vaciados se borren de verdad.
  await db.habits.put({
    ...draft,
    id,
    order: current.order,
    archived: current.archived,
    archivedAt: current.archivedAt,
    createdAt: current.createdAt,
    ...(current.readingReady && { readingReady: true as const }),
    updatedAt: Date.now(),
  });
}

/** A qué hora se hace; sin hora, se quita. */
export async function setHabitTime(id: string, time?: string): Promise<void> {
  await db.habits.update(id, { time, updatedAt: Date.now() });
}

/** Archivar conserva todo el historial; el hábito deja de aparecer en Hoy. */
export async function setArchived(id: string, archived: boolean): Promise<void> {
  const current = await db.habits.get(id);
  if (!current) return;
  const next: Habit = { ...current, archived: archived ? 1 : 0, updatedAt: Date.now() };
  if (archived) next.archivedAt = livedDay();
  else delete next.archivedAt;
  await db.habits.put(next);
}

/** Borra el hábito y todo lo anotado, también en el otro dispositivo al sincronizar. No se puede deshacer. */
export async function deleteHabit(id: string): Promise<void> {
  await db.transaction('rw', [db.habits, db.habitLogs, db.tombstones], async () => {
    const logs = await db.habitLogs.where('habitId').equals(id).toArray();
    for (const l of logs) await tombstone('habitLogs', `${id}|${l.date}`);
    await db.habitLogs.where('habitId').equals(id).delete();
    await db.habits.delete(id);
    await tombstone('habits', id);
  });
}

export async function reorderHabits(ids: string[]): Promise<void> {
  const now = Date.now();
  await db.transaction('rw', db.habits, async () => {
    await Promise.all(ids.map((id, order) => db.habits.update(id, { order, updatedAt: now })));
  });
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await db.settings.get(key);
  return row ? (row.value as T) : fallback;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  const row: Setting = { key, value, updatedAt: Date.now() };
  await db.settings.put(row);
}
