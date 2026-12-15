import { motion, useInView } from 'framer-motion';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { db } from '../../db/schema';
import type { WeeklyReview } from '../../db/types';
import { addDays, weekStart } from '../../domain/dates';
import { formatAmount, formatNumber, formatPercent } from '../../domain/format';
import { formatDuration } from '../../domain/focus';
import { weekLabel, weekSummary, type WeekSummary } from '../../domain/review';
import { ProgressRing } from '../../components/charts/ProgressRing';
import { CountUp } from '../../components/motion/CountUp';
import { useToday } from '../../hooks/useToday';
import '../journal/journal.css';
import '../progress/progress.css';
import './review.css';

const QUESTIONS = [
  { key: 'worked', title: '¿Qué funcionó esta semana?', hint: 'Lo que salió bien y querés repetir.' },
  { key: 'didnt', title: '¿Qué no funcionó?', hint: 'Sin juzgarte: solo observá qué se trabó.' },
  { key: 'adjust', title: '¿Qué ajusto para la próxima?', hint: 'Un cambio pequeño y concreto.' },
] as const;

type Answers = Pick<WeeklyReview, 'worked' | 'didnt' | 'adjust'>;

export function ReviewPage() {
  const today = useToday();
  const params = useParams();
  const navigate = useNavigate();
  const current = weekStart(today);
  const start = params.week && /^\d{4}-\d{2}-\d{2}$/.test(params.week) ? weekStart(params.week) : current;
  const go = (s: string) => navigate(s === current ? '/revision' : `/revision/${s}`, { replace: true });

  // Envuelto en un objeto para distinguir «cargando» de «no existe».
  const savedQ = useLiveQuery(async () => ({ r: await db.weeklyReviews.get(start) }), [start]);
  const saved = savedQ?.r;
  const all = useLiveQuery(() => db.weeklyReviews.orderBy('weekStart').reverse().toArray(), []);
  const data = useLiveQuery(async () => {
    const end = addDays(start, 6);
    const [habits, logs, sessions, journal, txs] = await Promise.all([
      db.habits.toArray(),
      db.habitLogs.where('date').between(start, end, true, true).toArray(),
      db.focusSessions.where('date').between(start, end, true, true).toArray(),
      db.journal.where('date').between(start, end, true, true).toArray(),
      db.transactions.where('date').between(start, end, true, true).toArray(),
    ]);
    return { habits, logs, sessions, journal, txs };
  }, [start]);

  const live = useMemo(() => (data ? weekSummary(start, today, data) : null), [data, start, today]);
  const loaded = savedQ !== undefined;

  return (
    <div className="page review">
      <header>
        <p className="eyebrow">Domingo de mirar atrás</p>
        <h1 className="page-title">Revisión semanal</h1>
      </header>

      <div className="period-nav" style={{ margin: '20px 0 18px' }}>
        <button className="icon-btn" aria-label="Semana anterior" onClick={() => go(addDays(start, -7))}>
          <ChevronLeft size={18} />
        </button>
        <span className="period-label">
          {weekLabel(start)}
          {start === current && <small> · esta semana</small>}
        </span>
        <button className="icon-btn" aria-label="Semana siguiente" disabled={start >= current} onClick={() => go(addDays(start, 7))}>
          <ChevronRight size={18} />
        </button>
      </div>

      {live && <Summary s={saved?.summary ?? live} frozen={!!saved} />}

      {loaded && <Questions key={start} start={start} saved={saved} live={live} />}

      {all && all.filter((r) => r.weekStart !== start).length > 0 && (
        <section>
          <h2 className="section-title">Revisiones anteriores</h2>
          <ul className="card past-reviews">
            {all
              .filter((r) => r.weekStart !== start)
              .map((r) => (
                <li key={r.weekStart}>
                  <Link to={`/revision/${r.weekStart}`}>
                    <span className="pr-week">{weekLabel(r.weekStart)}</span>
                    <span className="pr-adjust">{r.adjust || r.worked || '—'}</span>
                    <span className="pr-rate">{formatPercent(r.summary.habitRate)}</span>
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Summary({ s, frozen }: { s: WeekSummary; frozen: boolean }) {
  const barsRef = useRef<HTMLDivElement>(null);
  const barsIn = useInView(barsRef, { once: true, amount: 0.3 });
  return (
    <section className="card week-summary">
      <div className="ws-top">
        <ProgressRing value={s.habitRate} size={112} stroke={8} label={`Hábitos ${formatPercent(s.habitRate)}`}>
          <div className="ws-ring-in">
            <strong>
              <CountUp value={Math.round(s.habitRate * 100)} />
              <small> %</small>
            </strong>
            <span>hábitos</span>
          </div>
        </ProgressRing>
        <dl className="ws-stats">
          <div>
            <dt>Foco</dt>
            <dd>{s.focusMinutes ? formatDuration(s.focusMinutes) : '—'}</dd>
          </div>
          <div>
            <dt>Ánimo</dt>
            <dd>{s.moodAvg ? `${formatNumber(s.moodAvg, 1)} / 5` : '—'}</dd>
          </div>
          <div>
            <dt>Ingresos</dt>
            <dd className="ing">{formatAmount(Math.round(s.incomeCRC / 100) * 100, 'CRC')}</dd>
          </div>
          <div>
            <dt>Gastos</dt>
            <dd className="gas">{formatAmount(Math.round(s.expenseCRC / 100) * 100, 'CRC')}</dd>
          </div>
        </dl>
      </div>
      {s.perHabit.length > 0 && (
        <div className="cat-list ws-habits" ref={barsRef}>
          {s.perHabit.map((h) => (
            <div key={h.habitId} className="hbar">
              <span className="hbar-label">{h.name}</span>
              <span className="hbar-track">
                <motion.span
                  className="hbar-fill"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: barsIn ? h.rate : 0 }}
                  transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
                />
              </span>
              <span className="hbar-pct">{formatPercent(h.rate)}</span>
            </div>
          ))}
        </div>
      )}
      {frozen && <p className="ws-frozen">Resumen guardado junto con tu revisión.</p>}
    </section>
  );
}

function Questions({ start, saved, live }: { start: string; saved?: WeeklyReview; live: WeekSummary | null }) {
  const [a, setA] = useState<Answers>({
    worked: saved?.worked ?? '',
    didnt: saved?.didnt ?? '',
    adjust: saved?.adjust ?? '',
  });
  const [status, setStatus] = useState<'idle' | 'saved'>('idle');
  const dirty = !saved || a.worked !== saved.worked || a.didnt !== saved.didnt || a.adjust !== saved.adjust;
  const empty = !a.worked.trim() && !a.didnt.trim() && !a.adjust.trim();

  useEffect(() => {
    if (status !== 'saved') return;
    const t = window.setTimeout(() => setStatus('idle'), 2500);
    return () => window.clearTimeout(t);
  }, [status]);

  const save = async () => {
    if (!live || empty) return;
    await db.weeklyReviews.put({
      weekStart: start,
      worked: a.worked.trim(),
      didnt: a.didnt.trim(),
      adjust: a.adjust.trim(),
      // Se congela el resumen al momento de guardar
      summary: live,
      updatedAt: Date.now(),
    });
    setStatus('saved');
  };

  return (
    <section className="review-qs">
      {QUESTIONS.map((q, i) => (
        <div key={q.key} className="j-block">
          <h2 className="j-title">
            <span className="q-num">{i + 1}</span> {q.title}
          </h2>
          <p className="j-hint">{q.hint}</p>
          <textarea
            className="j-input j-area"
            aria-label={q.title}
            rows={3}
            value={a[q.key]}
            onChange={(e) => setA({ ...a, [q.key]: e.target.value })}
          />
        </div>
      ))}
      <div className="form-actions">
        <button className="btn btn-gold" disabled={empty || (!dirty && status !== 'saved')} onClick={() => void save()}>
          {status === 'saved' ? (
            <>
              <Check size={16} /> Guardada
            </>
          ) : saved ? (
            'Guardar cambios'
          ) : (
            'Guardar revisión'
          )}
        </button>
      </div>
    </section>
  );
}
