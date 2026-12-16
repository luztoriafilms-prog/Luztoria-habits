import { Plus, Timer, X } from 'lucide-react';
import { useState } from 'react';
import { db } from '../../db/schema';
import { removeLog, saveLog } from '../../db/actions';
import type { StudySession } from '../../db/types';
import { formatQty, studyMinutes, withUnit } from '../../domain/tracking';
import { HAPTIC, vibrate } from '../../hooks/haptics';
import { Footer, type FormProps } from './LogFooter';
import { clock, useWorkoutTimer } from './useWorkoutTimer';

/** Sesiones de estudio: área, tema, minutos y qué aprendiste. Caben varias por día. */
export function StudyForm(props: FormProps) {
  const { habit, date, log, logs, onClose } = props;
  const areas = habit.study ?? [];
  // Arranca en lo último que estudiaste.
  const last = [...logs].sort((a, b) => b.date.localeCompare(a.date)).find((l) => l.study?.length)?.study?.at(-1);
  const firstArea = areas.find((a) => a.name === last?.area) ?? areas[0];
  const [areaName, setAreaName] = useState(firstArea?.name ?? 'General');
  const area = areas.find((a) => a.name === areaName);
  const [topic, setTopic] = useState(last?.area === areaName ? last.topic : '');
  const [adding, setAdding] = useState<string | null>(null);
  const [minutes, setMinutes] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const timer = useWorkoutTimer(habit.id);

  const sessions = log?.study ?? [];
  const goal = habit.target?.value ?? 1;
  const store = async (study: StudySession[]) => {
    if (!study.length) return removeLog(habit.id, date);
    const full = studyMinutes(study) >= goal;
    await saveLog({ habitId: habit.id, date, level: full ? 'full' : 'minimum', study, ...(log?.note ? { note: log.note } : {}) });
    vibrate(full ? HAPTIC.complete : HAPTIC.minimum);
  };

  const addTopic = async () => {
    const t = adding?.trim().replace(/,/g, ' ');
    if (!t) return setAdding(null);
    const study = area
      ? areas.map((a) => (a.name === areaName && !a.topics.includes(t) ? { ...a, topics: [...a.topics, t] } : a))
      : [...areas, { name: areaName, topics: [t] }];
    await db.habits.update(habit.id, { study, updatedAt: Date.now() });
    setTopic(t);
    setAdding(null);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    let n = Number(minutes.trim().replace(',', '.'));
    if (timer.running) n = Math.max(1, Math.round(timer.seconds / 60));
    if (!topic) return setError('Elegí qué estudiaste.');
    if (!(n > 0) || n > 1440) return setError('Anotá los minutos, por ejemplo 30.');
    if (timer.running) await timer.stop();
    await store([
      ...sessions,
      { id: crypto.randomUUID(), area: areaName, topic, minutes: Math.round(n), ...(note.trim() ? { note: note.trim() } : {}) },
    ]);
    onClose();
  };

  return (
    <form className="log-form" onSubmit={save} noValidate>
      {sessions.length > 0 && (
        <div className="field">
          <span>Hoy llevás {withUnit(studyMinutes(sessions), 'minutos')}</span>
          <ul className="session-list">
            {sessions.map((s) => (
              <li key={s.id}>
                <span>
                  {s.topic} <small>{s.area}</small>
                </span>
                <b>{formatQty(s.minutes)} min</b>
                <button type="button" aria-label={`Quitar ${s.topic}`} onClick={() => void store(sessions.filter((x) => x.id !== s.id))}>
                  <X size={15} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <fieldset className="field">
        <legend>Área</legend>
        <div className="chips">
          {areas.map((a) => (
            <button
              type="button"
              key={a.name}
              className={'chip' + (a.name === areaName ? ' is-on' : '')}
              aria-pressed={a.name === areaName}
              onClick={() => {
                setAreaName(a.name);
                setTopic('');
                setError('');
              }}
            >
              {a.name}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="field">
        <legend>¿Qué estudiaste?</legend>
        <div className="chips chips-sm">
          {(area?.topics ?? []).map((t) => (
            <button
              type="button"
              key={t}
              className={'chip' + (t === topic ? ' is-on' : '')}
              aria-pressed={t === topic}
              onClick={() => {
                setTopic(t);
                setError('');
              }}
            >
              {t}
            </button>
          ))}
          <button type="button" className="chip chip-add" onClick={() => setAdding('')}>
            <Plus size={14} aria-hidden /> Otro
          </button>
        </div>
        {adding !== null && (
          <div className="duration">
            <input
              className="add-topic"
              value={adding}
              autoFocus
              maxLength={50}
              placeholder="Nombre del curso o tema"
              aria-label="Tema nuevo"
              onChange={(e) => setAdding(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                void addTopic();
              }}
            />
            <button type="button" className="btn" onClick={() => void addTopic()}>
              Agregar
            </button>
          </div>
        )}
      </fieldset>

      <fieldset className="field">
        <legend>¿Cuánto tiempo?</legend>
        <div className="duration">
          <label>
            <input inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="30" aria-label="Minutos" />
            <span>min</span>
          </label>
          {timer.running ? (
            <button
              type="button"
              className="btn btn-gold"
              onClick={() => {
                setMinutes(String(Math.max(1, Math.round(timer.seconds / 60))));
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
        </div>
        {timer.running && <small>Podés cerrar esto y estudiar: el tiempo no se pierde.</small>}
      </fieldset>

      <label className="field">
        <span>Qué aprendí (opcional)</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Nodos en paralelo, luz rebotada…" maxLength={300} />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <Footer {...props} label={sessions.length ? 'Sumar sesión' : 'Guardar sesión'} />
    </form>
  );
}
