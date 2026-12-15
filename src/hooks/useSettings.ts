import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';

/** Lee un ajuste y se actualiza solo cuando cambia. */
export function useSetting<T>(key: string, fallback: T): T {
  const row = useLiveQuery(() => db.settings.get(key), [key]);
  return row ? (row.value as T) : fallback;
}

export function useProfileName(): string {
  return useSetting<{ name: string }>('profile', { name: 'Pablo' }).name;
}
