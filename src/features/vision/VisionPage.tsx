import { motion } from 'framer-motion';
import { Check, ChevronLeft, ChevronRight, Minus, Pencil, Plus, Quote, Trash2, X } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { db } from '../../db/schema';
import type { Goal, Habit, HabitLog } from '../../db/types';
import {
  addAffirmation,
  bumpGoal,
  deleteAffirmation,
  saveVision,
  updateAffirmation,
  updateGoal,
} from '../../db/visionActions';
import { goalProgress, habitName, planningYear, yearElapsed } from '../../domain/vision';
import { formatInt, formatNumber, formatPercent } from '../../domain/format';
import { ProgressRing } from '../../components/charts/ProgressRing';
import { AffirmationText } from '../../components/motion/Affirmation';
import { useToday } from '../../hooks/useToday';
import { AREA } from './constants';
import './vision.css';

export function VisionPage() {
  const today = useToday();
  const [year, setYear] = useState(() => planningYear(today));
  const vision = useLiveQuery(() => db.visions.get(year), [year]);
  const goals = useLiveQuery(() => db.goals.where('year').equals(year).sortBy('order'), [year]);
  const habits = useLiveQuery(() => db.habits.toArray(), []);
  const logs = useLiveQuery(() => db.habitLogs.where('date').startsWith(`${year}-`).toArray(), [year]);
  const affirmations = useLiveQuery(() => db.affirmations.orderBy('order').toArray(), []);

  const elapsed = yearElapsed(year, today);
  const progress = (goals ?? []).map((g) => goalProgress(g, logs ?? []).value);
  const avg = progress.length ? progress.reduce((a, b) => a + b, 0) / progress.length : 0;

  return (
    <div className="page vision">
      <header className="vision-head">
        <p className="eyebrow">Mi norte</p>
        <div className="vision-year">
          <button className="icon-btn" aria-label="Año anterior" onClick={() => setYear(year - 1)}>
            <ChevronLeft size={18} />
          </button>
          <h1 className="page-title">Visión {year}</h1>
          <button className="icon-btn" aria-label="Año siguiente" onClick={() => setYear(year + 1)}>
            <ChevronRight size={18} />
          </button>
        </div>
      </header>

      {vision !== undefined || goals ? (
        <WordAndStatement key={year} year={year} word={vision?.word ?? ''} statement={vision?.statement ?? ''} />
      ) : null}

      <section className="year-progress card">
        <div>
          <span className="yp-label">El año va</span>
          <Bar value={elapsed} muted />
          <span className="yp-val">{formatPercent(elapsed)}</span>
        </div>
        <div>
          <span className="yp-label">Tus metas van</span>
          <Bar value={avg} />
          <span className="yp-val gold">{goals?.length ? formatPercent(avg) : '—'}</span>
        </div>
      </section>

      <section>
        <div className="vision-section-head">
          <h2 className="section-title">Metas del año</h2>
          <Link to={`/vision/meta/nueva?anio=${year}`} className="btn btn-gold btn-sm">
            <Plus size={16} aria-hidden /> Meta
          </Link>
        </div>
        {goals && goals.length === 0 && (
          <p className="muted">
            Escribí 3 a 5 metas grandes para {year}. Podés ligarlas a un hábito para que su avance se calcule solo.
          </p>
        )}
        <div className="goals">
          {goals?.map((g, i) => (
            <GoalCard key={g.id} goal={g} habits={habits ?? []} logs={logs ?? []} index={i} />
          ))}
        </div>
      </section>

      <Affirmations list={affirmations ?? []} />
    </div>
  );
}

function Bar({ value, muted }: { value: number; muted?: boolean }) {
  return (
    <span className="yp-track">
      <motion.span
        className={'yp-fill' + (muted ? ' muted' : '')}
        initial={{ scaleX: 0 }}
        whileInView={{ scaleX: value }}
        viewport={{ once: true }}
        transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
      />
    </span>
  );
}

function WordAndStatement({ year, word, statement }: { year: number; word: string; statement: string }) {
  const [w, setW] = useState(word);
  const [s, setS] = useState(statement);
  const [editingWord, setEditingWord] = useState(false);
  useEffect(() => setW(word), [word]);
  useEffect(() => setS(statement), [statement]);

  return (
    <section className="word card">
      <span className="eyebrow">Palabra del año</span>
      {editingWord || !word ? (
        <input
          className="word-input"
          value={w}
          autoFocus={editingWord}
          placeholder="Constancia"
          maxLength={24}
          onChange={(e) => setW(e.target.value)}
          onBlur={() => {
            setEditingWord(false);
            if (w.trim() !== word) void saveVision(year, { word: w.trim() });
          }}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          aria-label="Palabra del año"
        />
      ) : (
        <motion.button
          className="word-display"
          onClick={() => setEditingWord(true)}
          initial={{ opacity: 0, letterSpacing: '0.3em', filter: 'blur(6px)' }}
          animate={{ opacity: 1, letterSpacing: '0.02em', filter: 'blur(0px)' }}
          transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
          aria-label={`Palabra del año: ${word}. Tocá para cambiarla`}
        >
          {word}
        </motion.button>
      )}
      <label className="statement">
        <span className="eyebrow">Mi {year} es…</span>
        <textarea
          value={s}
          rows={3}
          placeholder="El año en que terminé mi primer documental, cuidé mi cuerpo y aprendí a ahorrar."
          onChange={(e) => setS(e.target.value)}
          onBlur={() => s !== statement && void saveVision(year, { statement: s })}
        />
      </label>
    </section>
  );
}

function GoalCard({ goal: g, habits, logs, index }: { goal: Goal; habits: Habit[]; logs: HabitLog[]; index: number }) {
  const p = goalProgress(g, logs);
  const area = AREA[g.area];
  const m = g.measure;
  const fmt = (n: number) => (Number.isInteger(n) ? formatInt(n) : formatNumber(n, 1));
  const detail =
    m.kind === 'check'
      ? g.done
        ? 'Lograda'
        : 'Pendiente'
      : m.kind === 'number'
        ? `${fmt(m.current)} de ${fmt(m.target)} ${m.unit}`
        : `${formatInt(p.current)} de ${formatInt(m.target)} veces · ${habitName(habits, m.habitId)}`;
  const step = m.kind === 'number' ? (m.target >= 1000 ? Math.pow(10, Math.floor(Math.log10(m.target)) - 1) : 1) : 1;

  return (
    <motion.article
      className={'goal card' + (g.done ? ' is-done' : '')}
      style={{ '--area': area.color } as React.CSSProperties}
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay: index * 0.05 }}
    >
      <ProgressRing value={p.value} size={64} stroke={5} color={area.color} label={formatPercent(p.value)}>
        <span className="goal-pct">{g.done ? <Check size={20} /> : formatPercent(p.value).replace(' ', '')}</span>
      </ProgressRing>
      <div className="goal-body">
        <span className="goal-area">{area.label}</span>
        <h3 className="goal-title">{g.title}</h3>
        {g.why && <p className="goal-why">“{g.why}”</p>}
        <span className="goal-detail">{detail}</span>
      </div>
      <div className="goal-actions">
        {m.kind === 'number' && !g.done && (
          <>
            <button className="icon-btn" aria-label={`Sumar ${fmt(step)}`} onClick={() => void bumpGoal(g.id, step)}>
              <Plus size={16} />
            </button>
            <button className="icon-btn" aria-label={`Restar ${fmt(step)}`} onClick={() => void bumpGoal(g.id, -step)}>
              <Minus size={16} />
            </button>
          </>
        )}
        {m.kind === 'check' && (
          <button
            className={'icon-btn' + (g.done ? ' is-on' : '')}
            aria-label={g.done ? 'Marcar como pendiente' : 'Marcar como lograda'}
            onClick={() => void updateGoal(g.id, { done: g.done ? 0 : 1 })}
          >
            <Check size={16} />
          </button>
        )}
        <Link to={`/vision/meta/${g.id}`} className="icon-btn" aria-label={`Editar ${g.title}`}>
          <Pencil size={15} />
        </Link>
      </div>
    </motion.article>
  );
}

function Affirmations({ list }: { list: { id: string; text: string; archived: 0 | 1 }[] }) {
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const active = list.filter((a) => !a.archived);

  return (
    <section>
      <h2 className="section-title">Afirmaciones</h2>
      <p className="section-note">
        Cada día aparece una en Hoy. Poné entre *asteriscos* las palabras que querés que brillen.
      </p>
      <ul className="affirmations">
        {active.map((a) => (
          <li key={a.id} className="affirmation card">
            <Quote size={16} className="aff-quote" aria-hidden />
            {editing === a.id ? (
              <form
                className="aff-edit"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (editText.trim()) void updateAffirmation(a.id, editText);
                  setEditing(null);
                }}
              >
                <textarea value={editText} onChange={(e) => setEditText(e.target.value)} rows={2} autoFocus />
                <div className="aff-edit-actions">
                  <button type="submit" className="btn btn-gold btn-sm">
                    Guardar
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>
                    <X size={14} /> Cancelar
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-danger btn-sm"
                    onClick={() => {
                      if (confirm('¿Borrar esta afirmación?')) void deleteAffirmation(a.id);
                    }}
                  >
                    <Trash2 size={14} /> Borrar
                  </button>
                </div>
              </form>
            ) : (
              <button
                className="aff-text"
                onClick={() => {
                  setEditing(a.id);
                  setEditText(a.text);
                }}
              >
                <AffirmationText text={a.text} />
              </button>
            )}
          </li>
        ))}
      </ul>
      <form
        className="aff-add"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          void addAffirmation(text);
          setText('');
        }}
      >
        <input
          className="j-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Soy *constante* y termino lo que empiezo"
        />
        <button className="icon-btn" type="submit" aria-label="Agregar afirmación" disabled={!text.trim()}>
          <Plus size={18} />
        </button>
      </form>
    </section>
  );
}
