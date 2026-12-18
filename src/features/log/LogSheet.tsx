import { useLiveQuery } from 'dexie-react-hooks';
import { Minus, Moon, Plus, Timer, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { db } from '../../db/schema';
import { saveLog, setDoneAt, setHabitTime } from '../../db/actions';
import type { Exercise, Habit, HabitLog, ISODate, LogLevel } from '../../db/types';
import { isLateClock } from '../../domain/lateNight';
import { unitMinutes } from '../../domain/focus';
import { formatLongDate, livedDay } from '../../domain/dates';
import { parseMoney } from '../../domain/format';
import {
  amountOf,
  formatQty,
  minimumAmount,
  MUSCLES,
  nextRoutine,
  ROUTINES,
  totalReps,
  trackingOf,
  withUnit,
} from '../../domain/tracking';
import { TimeField } from '../../components/ui/TimeField';
import { Segmented } from '../../components/ui/Segmented';
import { Sheet } from '../../components/ui/Sheet';
import { HAPTIC, vibrate } from '../../hooks/haptics';
import { Footer, type FormProps, type LogProps } from './LogFooter';
import { ChecklistForm, SimpleForm, SleepForm } from './MoreForms';
import { ReadingForm } from './ReadingForm';
import { StudyForm } from './StudyForm';
import { clock, useWorkoutTimer } from './useWorkoutTimer';
import '../habits/habits.css';
import './log.css';


/** Hoja para anotar qué se hizo un día: cuántas páginas, o qué entreno y cuánto duró. */
export function LogSheet(props: LogProps) {
  const { habit, date } = props;
  const data = useLiveQuery(async () => {
    const logs = await db.habitLogs.where('habitId').equals(habit.id).toArray();
    return { logs, log: logs.find((l) => l.date === date) };
  }, [habit.id, date]);
  if (!data) return null;
  const Form = { simple: habit.target ? AmountForm : SimpleForm, workout: WorkoutForm, study: StudyForm, checklist: ChecklistForm, sleep: SleepForm, reading: ReadingForm }[
    trackingOf(habit)
  ];
  return (
    <Sheet title={habit.name} eyebrow={formatLongDate(date)} onClose={props.onClose}>
      {!['sleep', 'checklist'].includes(trackingOf(habit)) && (
        <div className="sheet-time">
          <span>Lo planeás a las</span>
          <TimeField value={habit.time} label={`Hora de ${habit.name}`} onChange={(t) => void setHabitTime(habit.id, t)} onClear={() => void setHabitTime(habit.id)} />
        </div>
      )}
      {!['sleep', 'checklist'].includes(trackingOf(habit)) && <DoneAt habit={habit} date={date} log={data.log} />}
      <Form {...props} log={data.log} logs={data.logs} />
    </Sheet>
  );
}


/** A qué hora lo hiciste de verdad. De madrugada cuenta para el día anterior, y queda marcado. */
function DoneAt({ habit, date, log }: { habit: Habit; date: ISODate; log?: HabitLog }) {
  // Antes de guardar la marca, la hora se recuerda aquí y se usa al guardar.
  const [early, setEarly] = useState<string>();
  const value = log ? log.doneAt : early;
  const pick = (t?: string) => {
    setEarly(t);
    void setDoneAt(habit.id, date, t);
  };
  return (
    <div className="sheet-done">
      <div className="sheet-time">
        <span>Lo hiciste a las</span>
        <TimeField
          value={value}
          label={`Hora en que hiciste ${habit.name}`}
          initial={date < livedDay() ? '00:30' : undefined}
          onChange={pick}
          onClear={() => pick(undefined)}
        />
      </div>
      {isLateClock(value) && (
        <p className="sheet-late">
          <Moon size={14} aria-hidden /> De madrugada: cuenta para el {formatLongDate(date)} y queda marcado en Progreso.
        </p>
      )}
    </div>
  );
}

const toNumber = (s: string): number | null => {
  const n = parseMoney(s);
  return n === null ? null : n / 100;
};
const asText = (n: number | null | undefined) => (n === null || n === undefined ? '' : formatQty(n));

/* ---------- Páginas, minutos, vasos… ---------- */

function AmountForm(props: FormProps) {
  const { habit, date, log, onClose } = props;
  const target = habit.target!;
  const [text, setText] = useState(() => asText(log ? (amountOf(habit, log) ?? minimumAmount(habit)) : target.value));
  const [note, setNote] = useState(log?.note ?? '');
  const [error, setError] = useState('');
  const timer = useWorkoutTimer(habit.id);
  const perUnit = unitMinutes(habit);
  // El cronómetro se suma a lo que ya estaba anotado ese día.
  const timed = () => Math.round((((log && amountOf(habit, log)) ?? 0) + Math.max(1, Math.round(timer.seconds / 60)) / (perUnit ?? 1)) * 100) / 100;
  const n = toNumber(text);
  const full = n !== null && n >= target.value;
  const step = target.value >= 60 ? 5 : 1;
  const bump = (d: number) => setText(asText(Math.max(0, (n ?? 0) + d)));
  const quick = [...new Set([1, 2, Math.round(target.value / 2), target.value])].filter((x) => x > 0 && x <= target.value);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = timer.running ? timed() : n;
    if (amount === null || amount <= 0) return setError('Anotá una cantidad mayor que cero, o quitá la marca.');
    await saveLog({
      habitId: habit.id,
      date,
      level: amount >= target.value ? 'full' : 'minimum',
      value: amount,
      ...(note.trim() ? { note: note.trim() } : {}),
    });
    if (timer.running) await timer.stop();
    vibrate(amount >= target.value ? HAPTIC.complete : HAPTIC.minimum);
    onClose();
  };

  return (
    <form className="log-form" onSubmit={save} noValidate>
      <div className="amount">
        <button type="button" className="icon-btn" aria-label="Menos" onClick={() => bump(-step)} disabled={!n}>
          <Minus size={20} />
        </button>
        <label>
          <input
            inputMode="decimal"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError('');
            }}
            onFocus={(e) => e.target.select()}
            aria-label={`Cantidad de ${target.unit}`}
          />
          <span>{target.unit}</span>
        </label>
        <button type="button" className="icon-btn" aria-label="Más" onClick={() => bump(step)}>
          <Plus size={20} />
        </button>
      </div>
      {perUnit && (
        <div className="amount-timer">
          {timer.running ? (
            <button
              type="button"
              className="btn btn-gold"
              onClick={() => {
                setText(asText(timed()));
                void timer.stop();
              }}
            >
              <Timer size={16} aria-hidden /> Terminar · {clock(timer.seconds)}
            </button>
          ) : (
            <button type="button" className="btn" onClick={() => void timer.start()}>
              <Timer size={16} aria-hidden /> Cronómetro
            </button>
          )}
          {timer.running && <small>Podés cerrar esto: el tiempo no se pierde.</small>}
        </div>
      )}
      <div className="chips log-quick">
        {quick.map((q) => (
          <button type="button" key={q} className={'chip' + (n === q ? ' is-on' : '')} onClick={() => setText(asText(q))}>
            {q === target.value ? `Meta: ${formatQty(q)}` : formatQty(q)}
          </button>
        ))}
      </div>
      <p className={'log-verdict' + (full ? ' is-full' : '')}>
        {!n
          ? `Tu meta es ${withUnit(target.value, target.unit)}.`
          : full
            ? 'Meta cumplida.'
            : `${withUnit(n, target.unit)} de ${formatQty(target.value)}: cuenta como versión mínima y no rompés la cadena.`}
      </p>
      <label className="field">
        <span>Nota (opcional)</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Qué hiciste, cómo te fue…" maxLength={200} />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <Footer {...props} />
    </form>
  );
}

/* ---------- Entreno ---------- */

interface Row {
  key: string;
  name: string;
  sets: string;
  reps: string;
  weight: string;
}
const toRow = (e?: Exercise): Row => ({
  key: crypto.randomUUID(),
  name: e?.name ?? '',
  sets: asText(e?.sets),
  reps: asText(e?.reps),
  weight: asText(e?.weight),
});
function toExercises(rows: Row[]): Exercise[] {
  return rows
    .filter((r) => r.name.trim())
    .map((r) => {
      const e: Exercise = { name: r.name.trim() };
      const sets = toNumber(r.sets);
      const reps = toNumber(r.reps);
      const weight = toNumber(r.weight);
      if (sets) e.sets = Math.round(sets);
      if (reps) e.reps = Math.round(reps);
      if (weight) e.weight = weight;
      return e;
    });
}

const LEVELS: { value: LogLevel; label: string }[] = [
  { value: 'full', label: 'Completo' },
  { value: 'minimum', label: 'Lo que pude' },
];
const NUMS = [
  ['sets', 'series'],
  ['reps', 'reps'],
  ['weight', 'kg'],
] as const;

function WorkoutForm(props: FormProps) {
  const { habit, date, log, logs, onClose } = props;
  const suggested = nextRoutine(logs, date);
  const initial = log?.workout?.routine ?? (log?.level === 'minimum' ? 'casa' : suggested);
  const [routine, setRoutine] = useState(initial);
  const [level, setLevel] = useState<LogLevel>(log?.level ?? 'full');
  const [muscles, setMuscles] = useState<string[]>(
    () => log?.workout?.muscles ?? ROUTINES.find((r) => r.id === initial)?.muscles ?? [],
  );
  const [minutes, setMinutes] = useState(asText(log?.workout?.minutes));
  const [rows, setRows] = useState<Row[]>(() =>
    log?.workout?.exercises.length ? log.workout.exercises.map(toRow) : [toRow()],
  );
  const [note, setNote] = useState(log?.note ?? '');
  const [error, setError] = useState('');
  const timer = useWorkoutTimer(habit.id);

  const info = ROUTINES.find((r) => r.id === routine);
  const exercises = toExercises(rows);
  const reps = totalReps(exercises);
  const previous = logs
    .filter((l) => l.date < date && l.workout?.routine === routine && l.workout.exercises.length)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const known = [...new Set(logs.flatMap((l) => l.workout?.exercises.map((e) => e.name) ?? []))].sort();

  const pickRoutine = (id: string) => {
    setRoutine(id);
    setMuscles(ROUTINES.find((r) => r.id === id)?.muscles ?? []);
    if (id === 'casa') setLevel('minimum');
    else if (routine === 'casa') setLevel('full');
  };
  const edit = (key: string, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const stopTimer = () => {
    setMinutes(String(Math.max(1, Math.round(timer.seconds / 60))));
    void timer.stop();
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    let min = toNumber(minutes);
    if (minutes.trim() && min === null)
      return setError('No entendí la duración. Escribí solo los minutos, por ejemplo 45.');
    if (rows.some((r) => !r.name.trim() && (r.sets || r.reps || r.weight)))
      return setError('A un ejercicio le falta el nombre.');
    // Si guardás con el cronómetro andando, ese es el tiempo.
    if (timer.running) {
      min = Math.max(1, timer.seconds / 60);
      await timer.stop();
    }
    await saveLog({
      habitId: habit.id,
      date,
      level,
      ...(note.trim() ? { note: note.trim() } : {}),
      workout: { routine, muscles, exercises, ...(min ? { minutes: Math.round(min) } : {}) },
    });
    vibrate(level === 'full' ? HAPTIC.complete : HAPTIC.minimum);
    onClose();
  };

  return (
    <form className="log-form" onSubmit={save} noValidate>
      <fieldset className="field">
        <legend>¿Qué entrenaste?</legend>
        <div className="chips">
          {ROUTINES.map((r) => (
            <button
              type="button"
              key={r.id}
              className={'chip' + (routine === r.id ? ' is-on' : '')}
              aria-pressed={routine === r.id}
              onClick={() => pickRoutine(r.id)}
            >
              {r.label}
              {r.id === suggested && <small className="chip-tag">toca</small>}
            </button>
          ))}
        </div>
        {info?.tip && <p className="log-tip">{info.tip}</p>}
      </fieldset>

      <Segmented label="Nivel" options={LEVELS} value={level} onChange={setLevel} />

      <fieldset className="field">
        <legend>Músculos</legend>
        <div className="chips chips-sm">
          {MUSCLES.map((m) => {
            const on = muscles.includes(m.id);
            return (
              <button
                type="button"
                key={m.id}
                className={'chip' + (on ? ' is-on' : '')}
                aria-pressed={on}
                onClick={() => setMuscles((ms) => (ms.includes(m.id) ? ms.filter((x) => x !== m.id) : [...ms, m.id]))}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="field">
        <legend>¿Cuánto duraste?</legend>
        <div className="duration">
          <label>
            <input
              inputMode="numeric"
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              placeholder="45"
              aria-label="Minutos"
            />
            <span>min</span>
          </label>
          {timer.running ? (
            <button type="button" className="btn btn-gold" onClick={stopTimer}>
              <Timer size={16} aria-hidden /> Terminar · {clock(timer.seconds)}
            </button>
          ) : (
            <button type="button" className="btn" onClick={() => void timer.start()}>
              <Timer size={16} aria-hidden /> Cronómetro
            </button>
          )}
        </div>
        {timer.running && <small>Podés cerrar esto y seguir entrenando: el tiempo no se pierde.</small>}
      </fieldset>

      <fieldset className="field">
        <legend>Ejercicios</legend>
        {previous && !exercises.length && (
          <button
            type="button"
            className="btn btn-ghost log-copy"
            onClick={() => setRows(previous.workout!.exercises.map(toRow))}
          >
            Traer los de la última vez
          </button>
        )}
        <ul className="ex-list">
          {rows.map((r, i) => (
            <li key={r.key} className="ex-row">
              <input
                className="ex-name"
                value={r.name}
                list="ejercicios"
                placeholder={i === 0 ? 'Sentadilla abierta' : 'Otro ejercicio'}
                aria-label={`Ejercicio ${i + 1}`}
                onChange={(e) => edit(r.key, { name: e.target.value })}
              />
              <button
                type="button"
                className="icon-btn"
                aria-label={`Quitar ejercicio ${i + 1}`}
                onClick={() => setRows(rows.length > 1 ? rows.filter((x) => x.key !== r.key) : [toRow()])}
              >
                <Trash2 size={15} />
              </button>
              <div className="ex-nums">
                {NUMS.map(([k, label]) => (
                  <label key={k}>
                    <input
                      inputMode={k === 'weight' ? 'decimal' : 'numeric'}
                      value={r[k]}
                      onChange={(e) => edit(r.key, { [k]: e.target.value })}
                      aria-label={`${label} del ejercicio ${i + 1}`}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </li>
          ))}
        </ul>
        <datalist id="ejercicios">
          {known.map((k) => (
            <option key={k} value={k} />
          ))}
        </datalist>
        <div className="ex-foot">
          <button type="button" className="btn btn-ghost" onClick={() => setRows([...rows, toRow()])}>
            <Plus size={16} aria-hidden /> Otro ejercicio
          </button>
          {reps > 0 && <span>{withUnit(reps, 'repeticiones')} en total</span>}
        </div>
      </fieldset>

      <label className="field">
        <span>Nota (opcional)</span>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="No pude ir al gimnasio, entrené en casa"
          maxLength={300}
        />
      </label>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <Footer {...props} label="Guardar entreno" />
    </form>
  );
}
