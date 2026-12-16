import { useLiveQuery } from 'dexie-react-hooks';
import { Moon } from 'lucide-react';
import { db } from '../../db/schema';
import type { Habit } from '../../db/types';
import { setSetting } from '../../db/actions';
import { today } from '../../domain/dates';
import { clockOf, formatHours, formatTime, nightView, trackingOf } from '../../domain/tracking';
import { useSetting } from '../../hooks/useSettings';

/**
 * De noche, en Hoy: hora de dormir, hora de levantarse y cuánto dormirías según
 * el reloj. Es solo una guía: lo que cuenta es lo que se anota en el hábito.
 */
export function BedtimeNudge({ now, habits }: { now: Date; habits: Habit[] }) {
  const start = useSetting<number | null>('sleepStart', null);
  const habit = habits.find((h) => trackingOf(h) === 'sleep');
  // Si ya anotó que se levantó, la noche terminó.
  const woke = useLiveQuery(() => (habit ? db.habitLogs.get([habit.id, today(now)]) : undefined), [habit?.id, today(now)]);
  const plan = habit?.sleep;
  if (!plan) return null;
  const v = nightView(plan, now, start);
  if (!v || (now.getHours() < 12 && woke?.sleep)) return null;

  const title = v.inBed
    ? `Te acostaste a las ${formatTime(v.inBed)}`
    : v.toBed > 0
      ? `A la cama en ${formatHours(v.toBed)}`
      : v.toLatest >= 0
        ? 'Ya es hora de dormir'
        : 'Dormir es lo que sigue';
  const text = v.inBed
    ? 'Al levantarte, anotá la hora en Dormir bien.'
    : v.toBed > 0
      ? 'Andá bajando luces y pantallas.'
      : v.toLatest >= 0
        ? `Tenés hasta las ${formatTime(plan.latest)}.`
        : 'Se pasó la hora. Cada minuto de sueño todavía suma.';

  return (
    <section className="nudges" aria-label="Hora de dormir">
      <div className="card night">
        <div className="night-head">
          <span className="nudge-icon">
            <Moon size={18} />
          </span>
          <span className="nudge-text">
            <strong>{title}</strong>
            <span>{text}</span>
          </span>
          {v.inBed ? (
            <button className="nudge-later" onClick={() => void setSetting('sleepStart', null)}>
              Todavía no
            </button>
          ) : (
            <button className="btn btn-gold btn-sm" onClick={() => void setSetting('sleepStart', Date.now())}>
              Me acuesto
            </button>
          )}
        </div>

        <div className="night-times">
          <span>
            <small>Hora de dormir</small>
            <b>{formatTime(plan.bed)}</b>
          </span>
          <span>
            <small>Hora de levantarme</small>
            <b>{formatTime(plan.wake)}</b>
          </span>
        </div>
        {/* La noche planeada: en rojo lo que ya se fue, en dorado lo que queda */}
        <div className="night-bar" aria-hidden>
          <span className="is-lost" style={{ width: `${v.lost * 100}%` }} />
          <span className="is-left" />
        </div>

        <p className="night-now">
          <b>{formatHours(v.sleep)}</b>{' '}
          {v.inBed ? `vas a dormir si te levantás a las ${formatTime(plan.wake)}` : `vas a dormir si te acostás ya, a las ${formatTime(clockOf(now))}`}
        </p>
        <p className="night-sub">
          {v.inBed
            ? `Te quedan ${formatHours(v.left)} de sueño.`
            : v.sleep >= plan.minHours * 60
              ? `Cumplís tu mínimo de ${formatHours(plan.minHours * 60)}.`
              : `Te faltan ${formatHours(plan.minHours * 60 - v.sleep)} para tu mínimo de ${formatHours(plan.minHours * 60)}.`}
        </p>
      </div>
    </section>
  );
}
