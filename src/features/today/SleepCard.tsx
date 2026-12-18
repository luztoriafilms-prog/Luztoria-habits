import { useLiveQuery } from 'dexie-react-hooks';
import { Moon, Sunrise } from 'lucide-react';
import { useState } from 'react';
import { db } from '../../db/schema';
import type { Habit, HabitLog, ISODate } from '../../db/types';
import { removeLog, saveLog, setSetting } from '../../db/actions';
import { addDays, today, WEEKDAY_NAME, weekday } from '../../domain/dates';
import { bedMoment, nightChoices, nightPhase, wakeDayOf, wakeMoment } from '../../domain/night';
import { clockOf, formatHours, formatTime, nightView, sleepLevel, sleepMinutes, trackingOf } from '../../domain/tracking';
import { Segmented } from '../../components/ui/Segmented';
import { TimeField } from '../../components/ui/TimeField';
import { HAPTIC, vibrate } from '../../hooks/haptics';
import { useSetting } from '../../hooks/useSettings';

const dayName = (d: ISODate) => WEEKDAY_NAME[weekday(d)];

/**
 * Dormir, en Hoy, en un solo lugar: «Me acuesto» guarda la hora, la tarjeta se
 * queda con «Me desperté» hasta que lo toqués, y si se te olvidó ponés las horas a mano.
 */
export function SleepCard({ now, habits }: { now: Date; habits: Habit[] }) {
  const start = useSetting<number | null>('sleepStart', null);
  const habit = habits.find((h) => trackingOf(h) === 'sleep');
  const day = today(now);
  const logs = useLiveQuery(
    () => (habit ? db.habitLogs.where('date').between(addDays(day, -2), addDays(day, 1), true, true).filter((l) => l.habitId === habit.id).toArray() : []),
    [habit?.id, day],
  );
  const [editing, setEditing] = useState(false);
  const plan = habit?.sleep;
  if (!habit || !plan || !logs) return null;

  const logOn = (d: ISODate) => logs.find((l) => l.date === d);
  const phase = nightPhase(now, start, (d) => logOn(d)?.sleep);

  const save = async (wakeDay: ISODate, bed: string, wake: string) => {
    const prev = logOn(wakeDay);
    await saveLog({ ...prev, habitId: habit.id, date: wakeDay, level: sleepLevel(plan, { bed, wake }), sleep: { bed, wake } });
    if (start !== null && wakeDayOf(start) === wakeDay) await setSetting('sleepStart', null);
    vibrate(HAPTIC.complete);
  };

  const v = phase.kind === 'inBed' || phase.kind === 'evening' ? nightView(plan, now, start) : null;
  const counts = (d: ISODate) => (d === day ? 'hoy' : d === addDays(day, 1) ? `mañana ${dayName(d)}` : `el ${dayName(d)}`);

  let icon = <Moon size={18} />;
  let title: string;
  let text: string;
  let actions: React.ReactNode;

  switch (phase.kind) {
    case 'inBed':
      title = `Te acostaste a las ${formatTime(phase.bed)}`;
      text = `Cuenta para ${counts(phase.wakeDay)}. Al despertarte, tocá «Me desperté».`;
      actions = (
        <>
          <button type="button" className="btn btn-gold" onClick={() => void save(phase.wakeDay, phase.bed, clockOf(new Date()))}>
            <Sunrise size={16} aria-hidden /> Me desperté
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void setSetting('sleepStart', null)}>
            Ahora no
          </button>
        </>
      );
      break;
    case 'forgot':
      title = 'Se te olvidó marcar que te despertaste';
      text = `Te acostaste a las ${formatTime(phase.bed)} (cuenta para ${counts(phase.wakeDay)}). Poné a qué hora te despertaste.`;
      actions = (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void setSetting('sleepStart', null)}>
          Borrar
        </button>
      );
      break;
    case 'evening':
      title = v ? (v.toBed > 0 ? `A la cama en ${formatHours(v.toBed)}` : v.toLatest >= 0 ? 'Ya es hora de dormir' : 'Se pasó la hora') : 'Cuando te acostés';
      text = `Tocá «Me acuesto» y queda la hora. Esta noche cuenta para ${counts(phase.wakeDay)}.`;
      actions = (
        <button type="button" className="btn btn-gold" onClick={() => void setSetting('sleepStart', Date.now()).then(() => vibrate(HAPTIC.minimum))}>
          <Moon size={16} aria-hidden /> Me acuesto
        </button>
      );
      break;
    case 'done':
      icon = <Sunrise size={18} />;
      title = `Dormiste ${formatHours(sleepMinutes(phase.sleep))}`;
      text = `De ${formatTime(phase.sleep.bed)} a ${formatTime(phase.sleep.wake)} · cuenta para hoy`;
      actions = null;
      break;
    case 'missing':
      icon = <Sunrise size={18} />;
      title = '¿Cómo dormiste anoche?';
      text = 'Todavía no anotaste a qué hora te acostaste y te despertaste.';
      actions = null;
      break;
  }

  // Lo que se edita a mano: la noche en curso, o hoy por defecto.
  const editDay = phase.kind === 'inBed' || phase.kind === 'forgot' ? phase.wakeDay : day;
  const editLabel = phase.kind === 'done' ? 'Cambiar' : phase.kind === 'inBed' ? 'Cambiar la hora' : phase.kind === 'evening' ? 'Se me olvidó anotar una noche' : 'Poner la hora';

  return (
    <section className="nudges" aria-label="Dormir">
      <div className="card night">
        <div className="night-head">
          <span className="nudge-icon">{icon}</span>
          <span className="nudge-text">
            <strong>{title}</strong>
            <span>{text}</span>
          </span>
        </div>

        {phase.kind === 'evening' && v && !editing && (
          <p className="night-now">
            <b>{formatHours(v.sleep)}</b> vas a dormir si te acostás ya y te levantás a las {formatTime(plan.wake)}
          </p>
        )}
        {phase.kind === 'inBed' && v && !editing && <p className="night-now">Te quedan <b>{formatHours(v.left)}</b> hasta las {formatTime(plan.wake)}</p>}

        {!editing && (
          <div className="night-actions">
            {actions}
            <button
              type="button"
              className={phase.kind === 'missing' || phase.kind === 'forgot' ? 'btn btn-gold' : 'btn btn-ghost btn-sm'}
              onClick={() => setEditing(true)}
            >
              {editLabel}
            </button>
          </div>
        )}

        {editing && (
          <NightEditor
            key={editDay}
            now={now}
            first={editDay}
            current={phase.kind === 'inBed' || phase.kind === 'forgot' ? phase.wakeDay : undefined}
            inBed={phase.kind === 'inBed' || phase.kind === 'forgot' ? phase.bed : undefined}
            logOn={logOn}
            plan={{ bed: plan.bed, wake: plan.wake }}
            onSave={async (d, bed, wake) => {
              if (wake) await save(d, bed, wake);
              else await setSetting('sleepStart', bedMoment(d, bed));
              setEditing(false);
            }}
            onDelete={async (d) => {
              await removeLog(habit.id, d);
              if (start !== null && wakeDayOf(start) === d) await setSetting('sleepStart', null);
              setEditing(false);
            }}
            onCancel={() => setEditing(false)}
          />
        )}
      </div>
    </section>
  );
}

function NightEditor(props: {
  now: Date;
  first: ISODate;
  current?: ISODate;
  inBed?: string;
  logOn: (d: ISODate) => HabitLog | undefined;
  plan: { bed: string; wake: string };
  onSave: (d: ISODate, bed: string, wake: string) => Promise<void>;
  onDelete: (d: ISODate) => Promise<void>;
  onCancel: () => void;
}) {
  const { now, current, inBed, logOn, plan } = props;
  const day = today(now);
  const choices = nightChoices(now, current);
  const fill = (d: ISODate) => ({ bed: logOn(d)?.sleep?.bed ?? (d === current ? inBed : undefined) ?? '', wake: logOn(d)?.sleep?.wake ?? '' });
  const [pick, setPick] = useState(props.first);
  const [times, setTimes] = useState(fill(props.first));
  const [error, setError] = useState('');

  const label = (d: ISODate) => (d === day ? 'Hoy' : d === addDays(day, -1) ? 'Ayer' : 'Mañana');
  const ongoing = pick === current && !logOn(pick);

  const submit = async () => {
    const { bed, wake } = times;
    if (!bed) return setError('Poné a qué hora te acostaste.');
    const bedAt = bedMoment(pick, bed);
    if (bedAt > Date.now() + 60_000) return setError('Esa hora de acostarte todavía no llega.');
    if (!wake) {
      if (ongoing) return props.onSave(pick, bed, '');
      return setError('Poné a qué hora te despertaste.');
    }
    const wakeAt = wakeMoment(pick, wake);
    if (wakeAt > Date.now() + 60_000) return setError('Esa hora de despertarte todavía no llega.');
    if (wakeAt <= bedAt || sleepMinutes({ bed, wake }) === 0) return setError('La hora de despertarte tiene que ir después de la de acostarte.');
    await props.onSave(pick, bed, wake);
  };

  return (
    <div className="night-edit">
      <div className="field">
        <span>¿Para qué día cuenta?</span>
        <Segmented
          label="Día de la noche"
          options={choices.map((d) => ({ value: d, label: label(d) }))}
          value={pick}
          onChange={(d) => {
            setPick(d);
            setTimes(fill(d));
            setError('');
          }}
        />
        <small className="night-hint">
          La noche del {dayName(addDays(pick, -1))} al {dayName(pick)}. Cuenta para el {dayName(pick)}, el día en que te despertás.
        </small>
      </div>
      <div className="sleep-times">
        <div className="field">
          <span>Me acosté</span>
          <TimeField block value={times.bed} initial={plan.bed} label="Me acosté" onChange={(bed) => (setTimes((t) => ({ ...t, bed })), setError(''))} />
        </div>
        <div className="field">
          <span>Me desperté</span>
          <TimeField
            block
            value={times.wake}
            initial={plan.wake}
            label="Me desperté"
            onChange={(wake) => (setTimes((t) => ({ ...t, wake })), setError(''))}
            onClear={() => setTimes((t) => ({ ...t, wake: '' }))}
          />
        </div>
      </div>
      {times.bed && times.wake && <p className="night-hint">Dormiste {formatHours(sleepMinutes(times))}.</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="night-actions">
        <button type="button" className="btn btn-gold" onClick={() => void submit()}>
          Guardar
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={props.onCancel}>
          Cancelar
        </button>
        {logOn(pick)?.sleep && (
          <button type="button" className="btn btn-ghost btn-sm night-delete" onClick={() => void props.onDelete(pick)}>
            Borrar esta noche
          </button>
        )}
      </div>
    </div>
  );
}
