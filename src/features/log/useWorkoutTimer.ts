import { useEffect, useState } from 'react';
import { db } from '../../db/schema';
import { setSetting } from '../../db/actions';
import { useSetting } from '../../hooks/useSettings';

interface Running {
  habitId: string;
  startedAt: number;
}

/** Cronómetro de un hábito (uno a la vez). Guarda la hora de inicio, así sobrevive a cerrar la app. */
export function useWorkoutTimer(habitId: string) {
  const running = useSetting<Running | null>('workoutTimer', null);
  const startedAt = running?.habitId === habitId ? running.startedAt : null;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!startedAt) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [startedAt]);

  return {
    running: startedAt !== null,
    seconds: startedAt ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0,
    start: async () => {
      const other = running && running.habitId !== habitId;
      if (other && !confirm('Ya hay un cronómetro andando en otro hábito. ¿Pararlo y empezar este? Ese tiempo no se guarda.')) return;
      await setSetting('workoutTimer', { habitId, startedAt: Date.now() });
    },
    stop: () => db.settings.delete('workoutTimer'),
  };
}

export function clock(seconds: number): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(seconds / 3600);
  return `${h ? h + ':' : ''}${p(Math.floor(seconds / 60) % 60)}:${p(seconds % 60)}`;
}
