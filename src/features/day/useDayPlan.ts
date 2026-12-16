import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import { addDays, livedDay, weekStart } from '../../domain/dates';
import { dayPlan, type DayItem } from '../../domain/day';
import { useSetting } from '../../hooks/useSettings';
import { useNow } from '../../hooks/useToday';
import { useTimer } from '../focus/useTimer';

/** El plan de hoy, al día con el reloj, lo marcado y los cronómetros. */
export function useDayPlan(): DayItem[] | null {
  const now = useNow();
  const date = livedDay(now);
  const sleepStart = useSetting<number | null>('sleepStart', null);
  const stopwatch = useSetting<{ habitId: string } | null>('workoutTimer', null);
  const { state } = useTimer();
  const data = useLiveQuery(async () => {
    const monday = weekStart(date);
    return {
      habits: await db.habits.where('archived').equals(0).toArray(),
      logs: await db.habitLogs.where('date').between(monday, addDays(monday, 6), true, true).toArray(),
    };
  }, [date]);
  if (!data) return null;
  const running = stopwatch?.habitId ?? (state?.running && state.phase === 'focus' ? state.habitId : undefined);
  return dayPlan({ ...data, now, sleepStart, running });
}
