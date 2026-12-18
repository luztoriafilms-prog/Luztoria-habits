import { Check, PackageX } from 'lucide-react';
import { useState } from 'react';
import { saveLog, setChecked, setItemTime, setOutOfStock } from '../../db/actions';
import type { LogLevel } from '../../db/types';
import { addDays, WEEKDAY_NAME, weekday } from '../../domain/dates';
import { isOut, itemsOn } from '../../domain/gaps';
import { bedtimeFor, checkedOf, formatHours, formatTime, sleepLevel, sleepMinutes } from '../../domain/tracking';
import { Segmented } from '../../components/ui/Segmented';
import { TimeField } from '../../components/ui/TimeField';
import { HAPTIC, vibrate } from '../../hooks/haptics';
import { useSetting } from '../../hooks/useSettings';
import { Footer, type FormProps } from './LogFooter';
import { Tonight } from './Tonight';

const LEVELS: { value: LogLevel; label: string }[] = [
  { value: 'full', label: 'Completo' },
  { value: 'minimum', label: 'Lo mínimo' },
];

/** Hábito sin cantidad: hecho o mínimo, y una nota. */
export function SimpleForm(props: FormProps) {
  const { habit, date, log, onClose } = props;
  const [level, setLevel] = useState<LogLevel>(log?.level ?? 'full');
  const [note, setNote] = useState(log?.note ?? '');
  return (
    <form
      className="log-form"
      onSubmit={async (e) => {
        e.preventDefault();
        await saveLog({ habitId: habit.id, date, level, ...(note.trim() ? { note: note.trim() } : {}) });
        vibrate(level === 'full' ? HAPTIC.complete : HAPTIC.minimum);
        onClose();
      }}
    >
      <Segmented label="Nivel" options={LEVELS} value={level} onChange={setLevel} />
      {habit.minimum && <p className="log-tip">Lo mínimo: {habit.minimum}</p>}
      <label className="field">
        <span>Nota (opcional)</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Cómo te fue…" maxLength={300} />
      </label>
      <Footer {...props} />
    </form>
  );
}

/** Lista del día: se guarda con cada toque. */
export function ChecklistForm(props: FormProps) {
  const { habit, date, log, onClose } = props;
  const checked = checkedOf(habit, log);
  const items = habit.items ?? [];
  const there = itemsOn(habit, date).length;
  return (
    <form
      className="log-form"
      onSubmit={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <ul className="check-list">
        {items.map((i) => {
          const on = checked.includes(i.id);
          const out = isOut(i, date);
          return (
            <li key={i.id} className={out ? 'is-out' : ''}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                disabled={out}
                onClick={() => {
                  void setChecked(habit, date, on ? checked.filter((x) => x !== i.id) : [...checked, i.id]);
                  vibrate(on ? HAPTIC.undo : HAPTIC.minimum);
                }}
              >
                <span className="check-box">{on && <Check size={15} strokeWidth={2.8} />}</span>
                <span>
                  {i.name}
                  {out ? <small>No tengo · no cuenta en contra</small> : i.hint && <small>{i.hint}</small>}
                </span>
                {i.time && !out && (
                  <b>
                    <small>Planeado</small>
                    {formatTime(i.time)}
                  </b>
                )}
              </button>
              <button
                type="button"
                className="out-btn"
                aria-pressed={out}
                aria-label={out ? `Ya tengo ${i.name}` : `No tengo ${i.name}`}
                onClick={() => {
                  void setOutOfStock(habit.id, i.id, date, !out);
                  vibrate(HAPTIC.minimum);
                }}
              >
                {!out && <PackageX size={14} aria-hidden />}
                {out ? 'Ya tengo' : 'No tengo'}
              </button>
              {!out && (
                <div className="item-time">
                  <span>{on ? 'Lo hiciste a las' : '¿Ya lo hiciste? Poné la hora'}</span>
                  <TimeField
                    value={log?.checkedAt?.[i.id]}
                    initial={i.time}
                    label={`Hora en que hiciste ${i.name}`}
                    onChange={(t) => {
                      void setItemTime(habit, date, i.id, t);
                      if (!on) vibrate(HAPTIC.minimum);
                    }}
                    onClear={() => void setItemTime(habit, date, i.id)}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className={'log-verdict' + (there && checked.length === there ? ' is-full' : '')}>
        {there ? `${checked.length} de ${there}` : 'No tenés ninguna: el día no cuenta'}
        {there > 0 && there < items.length && ` · ${items.length - there} que no tenés`}
      </p>
      <Footer {...props} label="Listo" />
    </form>
  );
}

/** A qué hora te acostaste y te levantaste. `date` es el día en que te levantaste. */
export function SleepForm(props: FormProps) {
  const { habit, date, log, onClose } = props;
  const plan = habit.sleep!;
  const start = useSetting<number | null>('sleepStart', null);
  const [bedEdit, setBed] = useState(log?.sleep?.bed ?? '');
  const bed = bedEdit || bedtimeFor(date, start) || '';
  const [wake, setWake] = useState(log?.sleep?.wake ?? props.wake ?? '');
  const [note, setNote] = useState(log?.note ?? '');
  const [error, setError] = useState('');

  const ready = !!bed && !!wake;
  const level = ready ? sleepLevel(plan, { bed, wake }) : null;
  const verdict = !ready
    ? `Meta: en la cama a las ${formatTime(plan.bed)}, ${formatTime(plan.latest)} a más tardar, y arriba a las ${formatTime(plan.wake)}.`
    : `${formatHours(sleepMinutes({ bed, wake }))}. ` +
      (level === 'full'
        ? 'A la hora y con buen descanso.'
        : level === 'minimum'
          ? 'Cumpliste a medias: o la hora o las horas.'
          : 'Tarde y pocas horas. Queda en rojo; esta noche es otra oportunidad.');

  return (
    <>
    <form
      className="log-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!ready) return setError('Poné las dos horas.');
        if (sleepMinutes({ bed, wake }) === 0) return setError('Las dos horas son iguales. Revisalas.');
        await saveLog({ habitId: habit.id, date, level: level!, sleep: { bed, wake }, ...(note.trim() ? { note: note.trim() } : {}) });
        vibrate(level === 'full' ? HAPTIC.complete : HAPTIC.minimum);
        onClose();
      }}
      noValidate
    >
      <p className="log-tip">
        Noche del {WEEKDAY_NAME[weekday(addDays(date, -1))]} al {WEEKDAY_NAME[weekday(date)]}. Cuenta para el {WEEKDAY_NAME[weekday(date)]}, el día en que te levantás.
      </p>
      <div className="sleep-times">
        <div className="field">
          <span>Me acosté</span>
          <TimeField block value={bed} initial={plan.bed} label="Me acosté" onChange={setBed} />
        </div>
        <div className="field">
          <span>Me levanté</span>
          <TimeField block value={wake} initial={plan.wake} label="Me levanté" onChange={setWake} />
        </div>
      </div>
      <p className={'log-verdict lvl-' + (level ?? 'none')}>{verdict}</p>
      <label className="field">
        <span>Nota (opcional)</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Qué te ayudó o qué te desveló" maxLength={300} />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <Footer {...props} />
    </form>
    <Tonight date={date} />
    </>
  );
}
