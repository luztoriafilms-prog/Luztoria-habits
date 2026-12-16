import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import { trackingOf } from '../../domain/tracking';

/** Libros, lecturas anotadas y la meta diaria de páginas. */
export function useReading() {
  return useLiveQuery(async () => {
    const habits = (await db.habits.toArray()).filter((h) => trackingOf(h) === 'reading');
    const habit = habits.find((h) => !h.archived);
    const logs = (await db.habitLogs.where('habitId').anyOf(habits.map((h) => h.id)).toArray()).filter((l) => l.reading?.length);
    return { books: await db.books.toArray(), logs, habit, goal: habit?.target?.value ?? 10 };
  }, []);
}
