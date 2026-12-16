import { AnimatePresence, motion } from 'framer-motion';
import { CalendarDays, Check, ChevronLeft, ChevronRight, Plus, Save, Timer, X, Zap } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { db } from '../../db/schema';
import type { JournalEntry } from '../../db/types';
import { addDays, formatLongDate } from '../../domain/dates';
import { formatInt } from '../../domain/format';
import { Icon } from '../../components/ui/Icon';
import { MonthCalendar } from '../../components/ui/MonthCalendar';
import { HAPTIC, vibrate } from '../../hooks/haptics';
import { useToday } from '../../hooks/useToday';
import { EMOTIONS, ENERGY_LABELS, MOODS } from './constants';
import { MoodChart } from './MoodChart';
import './journal.css';

const timeFmt = new Intl.DateTimeFormat('es-CR', { hour: 'numeric', minute: '2-digit', hour12: true });

type Draft = Omit<JournalEntry, 'date' | 'updatedAt'>;

const EMPTY: Draft = {
  gratitude: ['', '', ''],
  intention: '',
  note: '',
  emotions: [],
  activities: [],
  goodThing: '',
};

function isEmpty(d: Draft): boolean {
  return (
    !d.mood &&
    !d.energy &&
    d.gratitude.every((g) => !g.trim()) &&
    !d.intention.trim() &&
    !d.note.trim() &&
    !d.emotions?.length &&
    !d.activities?.length &&
    !d.goodThing?.trim()
  );
}

export function JournalPage() {
  const today = useToday();
  const { date: param } = useParams();
  const navigate = useNavigate();
  const date = param && /^\d{4}-\d{2}-\d{2}$/.test(param) && param <= today ? param : today;
  const [showCal, setShowCal] = useState(false);

  const entries = useLiveQuery(() => db.journal.toArray(), []);
  const marks = new Map(entries?.map((e) => [e.date, e.mood ?? (true as const)]) ?? []);

  const go = (d: string) => navigate(d === today ? '/journal' : `/journal/${d}`);

  return (
    <div className="page journal">
      <header className="journal-head">
        <p className="eyebrow">Mi cuaderno</p>
        <h1 className="page-title">Journal</h1>
      </header>

      <div className="journal-nav">
        <button className="icon-btn" aria-label="Día anterior" onClick={() => go(addDays(date, -1))}>
          <ChevronLeft size={18} />
        </button>
        <button className="journal-date" onClick={() => setShowCal((s) => !s)} aria-expanded={showCal}>
          <CalendarDays size={16} aria-hidden />
          <span>{date === today ? 'Hoy · ' : ''}{formatLongDate(date)}</span>
        </button>
        <button
          className="icon-btn"
          aria-label="Día siguiente"
          disabled={date >= today}
          onClick={() => go(addDays(date, 1))}
        >
          <ChevronRight size={18} />
        </button>
      </div>

      <AnimatePresence initial={false}>
        {showCal && (
          <motion.div
            className="card journal-cal"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <MonthCalendar
              selected={date}
              max={today}
              marks={marks}
              onSelect={(d) => {
                go(d);
                setShowCal(false);
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <EntryEditor key={date} date={date} />

      <section>
        <h2 className="section-title">Tu ánimo en el tiempo</h2>
        <MoodChart entries={entries ?? []} today={today} />
      </section>
    </div>
  );
}

/** Formulario de un día. Se guarda solo, medio segundo después de cada cambio. */
function EntryEditor({ date }: { date: string }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef<Draft | null>(null);

  useEffect(() => {
    void db.journal.get(date).then((e) => {
      const d: Draft = e ? { ...EMPTY, ...e } : { ...EMPTY, gratitude: ['', '', ''] };
      setDraft(d);
      latest.current = d;
    });
  }, [date]);

  const persist = async (d: Draft) => {
    if (isEmpty(d)) {
      await db.transaction('rw', [db.journal, db.tombstones], async () => {
        if (!(await db.journal.get(date))) return;
        await db.journal.delete(date);
        // Para que al sincronizar no vuelva desde el otro dispositivo.
        await db.tombstones.put({ id: `journal|${date}`, table: 'journal', key: date, deletedAt: Date.now() });
      });
    } else {
      await db.journal.put({ ...d, date, updatedAt: Date.now() });
    }
    setSaved('saved');
  };

  // Guardar lo pendiente si se cambia de día o se sale de la pantalla.
  useEffect(
    () => () => {
      if (timer.current !== undefined && latest.current) {
        window.clearTimeout(timer.current);
        void persist(latest.current);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const update = (patch: Partial<Draft>) => {
    if (!draft) return;
    const next = { ...draft, ...patch };
    setDraft(next);
    latest.current = next;
    setSaved('saving');
    setSavedAt(null);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      void persist(next);
    }, 500);
  };

  /** Botón: guarda ya mismo, sin esperar el guardado automático. */
  const saveNow = async () => {
    if (!draft) return;
    window.clearTimeout(timer.current);
    timer.current = undefined;
    await persist(draft);
    setSavedAt(new Date());
    vibrate(HAPTIC.complete);
  };

  const habits = useLiveQuery(() => db.habits.toArray(), []);
  const logs = useLiveQuery(() => db.habitLogs.where('date').equals(date).toArray(), [date]);
  const focusMin = useLiveQuery(
    async () => (await db.focusSessions.where('date').equals(date).toArray()).reduce((s, f) => s + f.minutes, 0),
    [date],
  );
  const [newActivity, setNewActivity] = useState('');

  if (!draft) return <div style={{ minHeight: 400 }} />;

  const done = (logs ?? [])
    .map((l) => ({ log: l, habit: habits?.find((h) => h.id === l.habitId) }))
    .filter((x) => x.habit && x.log.level !== 'fail');

  const addActivity = () => {
    const t = newActivity.trim();
    if (!t) return;
    update({ activities: [...(draft.activities ?? []), t] });
    setNewActivity('');
  };

  const toggleEmotion = (id: string) => {
    const set = new Set(draft.emotions ?? []);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    update({ emotions: [...set] });
  };

  return (
    <motion.div
      className="journal-form"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
    >
      <div className="save-state" aria-live="polite">
        {saved === 'saving' ? 'Guardando…' : saved === 'saved' ? (
          <>
            <Check size={13} aria-hidden /> Guardado
          </>
        ) : null}
      </div>

      {/* Ánimo */}
      <section className="card j-block">
        <h2 className="j-title">¿Cómo te sentís?</h2>
        <div className="moods" role="radiogroup" aria-label="Estado de ánimo">
          {MOODS.map(({ value, label, icon: I }) => (
            <button
              key={value}
              role="radio"
              aria-checked={draft.mood === value}
              className={'mood' + (draft.mood === value ? ' is-on' : '')}
              onClick={() => update({ mood: draft.mood === value ? undefined : value })}
            >
              <motion.span animate={{ scale: draft.mood === value ? 1.15 : 1 }} transition={{ type: 'spring', stiffness: 500, damping: 20 }}>
                <I size={30} strokeWidth={1.4} />
              </motion.span>
              <span>{label}</span>
            </button>
          ))}
        </div>

        <h3 className="j-sub">Energía</h3>
        <div className="energy" role="radiogroup" aria-label="Energía">
          {[1, 2, 3, 4, 5].map((v) => (
            <button
              key={v}
              role="radio"
              aria-checked={draft.energy === v}
              aria-label={`${v}: ${ENERGY_LABELS[v - 1]}`}
              className={'energy-bar' + ((draft.energy ?? 0) >= v ? ' is-on' : '')}
              onClick={() => update({ energy: draft.energy === v ? undefined : (v as 1 | 2 | 3 | 4 | 5) })}
            >
              <Zap size={14} aria-hidden />
            </button>
          ))}
          <span className="energy-label">{draft.energy ? ENERGY_LABELS[draft.energy - 1] : 'Sin marcar'}</span>
        </div>

        <h3 className="j-sub">Emociones</h3>
        <div className="chips emotions">
          {EMOTIONS.map((e) => {
            const on = draft.emotions?.includes(e.id);
            return (
              <button
                key={e.id}
                className={'chip emotion ' + e.tone + (on ? ' is-on' : '')}
                aria-pressed={on}
                onClick={() => toggleEmotion(e.id)}
              >
                {e.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Intención */}
      <section className="card j-block">
        <h2 className="j-title">Intención del día</h2>
        <input
          className="j-input j-intention"
          value={draft.intention}
          onChange={(e) => update({ intention: e.target.value })}
          placeholder="Hoy voy a…"
        />
      </section>

      {/* Gratitud */}
      <section className="card j-block">
        <h2 className="j-title">Tres cosas por las que estoy agradecido</h2>
        <ol className="gratitude">
          {draft.gratitude.map((g, i) => (
            <li key={i}>
              <span className="g-num">{i + 1}</span>
              <input
                className="j-input"
                value={g}
                onChange={(e) => {
                  const next = [...draft.gratitude] as [string, string, string];
                  next[i] = e.target.value;
                  update({ gratitude: next });
                }}
                placeholder={['Algo de hoy…', 'Alguien…', 'Algo simple…'][i]}
              />
            </li>
          ))}
        </ol>
      </section>

      {/* Hoy hice */}
      <section className="card j-block">
        <h2 className="j-title">Hoy hice</h2>
        <ul className="did-list">
          {done.map(({ log, habit }) => (
            <li key={log.habitId} className="did auto">
              <span className="did-icon" style={{ color: habit!.color }}>
                <Icon name={habit!.icon} size={16} />
              </span>
              {habit!.name}
              {log.level === 'minimum' && <small> · versión mínima</small>}
            </li>
          ))}
          {!!focusMin && (
            <li className="did auto">
              <span className="did-icon">
                <Timer size={16} />
              </span>
              {formatInt(focusMin)} minutos de foco
            </li>
          )}
          {(draft.activities ?? []).map((a, i) => (
            <li key={i} className="did">
              <span className="did-icon">
                <Check size={16} />
              </span>
              {a}
              <button
                className="did-remove"
                aria-label={`Quitar ${a}`}
                onClick={() => update({ activities: draft.activities!.filter((_, j) => j !== i) })}
              >
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
        {done.length === 0 && !draft.activities?.length && !focusMin && (
          <p className="j-hint">Los hábitos que marqués aparecen aquí solos.</p>
        )}
        <form
          className="did-add"
          onSubmit={(e) => {
            e.preventDefault();
            addActivity();
          }}
        >
          <input
            className="j-input"
            value={newActivity}
            onChange={(e) => setNewActivity(e.target.value)}
            placeholder="Agregar algo que hiciste…"
          />
          <button type="submit" className="icon-btn" aria-label="Agregar actividad" disabled={!newActivity.trim()}>
            <Plus size={18} />
          </button>
        </form>
      </section>

      {/* Algo bueno */}
      <section className="card j-block">
        <h2 className="j-title">Algo bueno que pasó</h2>
        <textarea
          className="j-input j-area"
          rows={2}
          value={draft.goodThing ?? ''}
          onChange={(e) => update({ goodThing: e.target.value })}
          placeholder="Por pequeño que sea…"
        />
      </section>

      {/* Nota libre */}
      <section className="card j-block">
        <h2 className="j-title">Nota libre</h2>
        <textarea
          className="j-input j-area j-note"
          rows={6}
          value={draft.note}
          onChange={(e) => update({ note: e.target.value })}
          placeholder="Lo que quieras escribir…"
        />
      </section>

      <div className={'j-save' + (savedAt ? ' is-done' : '')}>
        <button type="button" className="btn btn-gold" disabled={isEmpty(draft)} onClick={() => void saveNow()}>
          {savedAt ? <Check size={17} aria-hidden /> : <Save size={17} aria-hidden />}
          {savedAt ? 'Día guardado' : 'Guardar mi día'}
        </button>
        <p role="status">
          {savedAt
            ? `Guardado: ${timeFmt.format(savedAt)} Podés volver cuando querás.`
            : 'También se guarda solo mientras escribís.'}
        </p>
      </div>
    </motion.div>
  );
}
