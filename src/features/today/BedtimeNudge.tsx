import { Moon } from 'lucide-react';
import type { Habit } from '../../db/types';
import { setSetting } from '../../db/actions';
import { formatTime, trackingOf } from '../../domain/tracking';
import { useSetting } from '../../hooks/useSettings';

/** De noche, en Hoy: cuánto falta para acostarse y el botón que anota la hora. */
export function BedtimeNudge({ now, habits }: { now: Date; habits: Habit[] }) {
  const start = useSetting<number | null>('sleepStart', null);
  const plan = habits.find((h) => trackingOf(h) === 'sleep')?.sleep;
  if (!plan) return null;

  // Minutos desde el mediodía, para que la madrugada siga a la noche.
  const since = (h: number, m: number) => ((h * 60 + m - 720 + 1440) % 1440);
  const of = (t: string) => since(Number(t.slice(0, 2)), Number(t.slice(3)));
  const n = since(now.getHours(), now.getMinutes());
  if (n < of(plan.bed) - 60 || n > of(plan.wake) - 60) return null;
  if (start && now.getTime() - start < 8 * 3_600_000) return null;

  const left = of(plan.bed) - n;
  const title = left > 0 ? `A la cama en ${left} min` : n <= of(plan.latest) ? 'Ya es hora de dormir' : 'Dormir es lo que sigue';
  const text =
    left > 0
      ? 'Andá bajando luces y pantallas.'
      : n <= of(plan.latest)
        ? `Tenés hasta las ${formatTime(plan.latest)}.`
        : 'Se pasó la hora. Cada minuto de sueño todavía suma.';

  return (
    <section className="nudges" aria-label="Hora de dormir">
      <div className="card nudge">
        <span className="nudge-icon">
          <Moon size={18} />
        </span>
        <span className="nudge-text">
          <strong>{title}</strong>
          <span>{text}</span>
        </span>
        <button className="btn btn-gold btn-sm" onClick={() => void setSetting('sleepStart', Date.now())}>
          Me acuesto
        </button>
      </div>
    </section>
  );
}
