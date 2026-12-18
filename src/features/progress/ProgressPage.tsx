import { motion, useInView } from 'framer-motion';
import { ChevronLeft, ChevronRight, Flame, ShieldAlert, Trophy } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { db } from '../../db/schema';
import type { Habit, HabitLog, ISODate, Weekday } from '../../db/types';
import { addDays, WEEKDAY_NAME, WEEKDAY_SHORT } from '../../domain/dates';
import { formatInt, formatPercent } from '../../domain/format';
import {
  bestWeekday,
  categoryRates,
  combinedRate,
  dayRate,
  habitRate,
  indexLogs,
  previousSlice,
  periodOf,
  shiftPeriod,
  streakOf,
  trend,
  weekdayRates,
  type LogIndex,
  type PeriodKind,
} from '../../domain/stats';
import { ProgressRing } from '../../components/charts/ProgressRing';
import { Heatmap } from '../../components/charts/Heatmap';
import { BarTrend } from '../../components/charts/BarTrend';
import { CountUp } from '../../components/motion/CountUp';
import { GoldHighlight } from '../../components/motion/GoldHighlight';
import { Segmented } from '../../components/ui/Segmented';
import { Icon } from '../../components/ui/Icon';
import { useToday } from '../../hooks/useToday';
import { formatQty, isTracked, totals, trackingOf, unitOf, withUnit } from '../../domain/tracking';
import '../today/today.css';
import '../log/log.css';
import { CATEGORY_LABEL } from '../habits/constants';
import { Board, Growth, Result } from './Board';
import { LateNight } from './LateNight';
import { BodyProgress } from './BodyProgress';
import './progress.css';

const KINDS: { value: PeriodKind; label: string }[] = [
  { value: 'semana', label: 'Semana' },
  { value: 'mes', label: 'Mes' },
  { value: 'año', label: 'Año' },
];

export function ProgressPage() {
  const today = useToday();
  const habits = useLiveQuery(() => db.habits.orderBy('order').toArray(), []);
  const logs = useLiveQuery(() => db.habitLogs.toArray(), []);
  const [kind, setKind] = useState<PeriodKind>('semana');
  const [anchor, setAnchor] = useState<ISODate>(today);
  const idx = useMemo(() => (logs ? indexLogs(logs) : null), [logs]);

  if (!habits || !idx || !logs) return <div className="page" />;
  return (
    <Content
      habits={habits}
      logs={logs}
      idx={idx}
      today={today}
      kind={kind}
      setKind={(k) => {
        setKind(k);
        setAnchor(today);
      }}
      anchor={anchor}
      setAnchor={setAnchor}
    />
  );
}

interface ContentProps {
  habits: Habit[];
  logs: HabitLog[];
  idx: LogIndex;
  today: ISODate;
  kind: PeriodKind;
  setKind: (k: PeriodKind) => void;
  anchor: ISODate;
  setAnchor: (d: ISODate) => void;
}

function Content({ habits, logs, idx, today, kind, setKind, anchor, setAnchor }: ContentProps) {
  const [heatHabit, setHeatHabit] = useState<string>('todos');
  const period = periodOf(kind, anchor);
  const active = habits.filter((h) => !h.archived);
  const canNext = shiftPeriod(period, 1).from <= today;

  const total = combinedRate(habits, idx, period.from, period.to, today);
  const perHabit = active.map((h) => ({
    habit: h,
    rate: habitRate(h, idx, period.from, period.to, today),
    streak: streakOf(h, idx, today),
  }));
  const cats = categoryRates(habits, idx, period.from, period.to, today);
  const bars = trend(habits, idx, period, today).map((t) => ({
    key: t.key,
    label: t.label,
    value: t.rate.scheduled ? t.rate.rate : null,
    future: t.future,
    highlight: t.key === today,
  }));

  // El mejor día se mide en las últimas 12 semanas para que tenga sentido.
  const wdRates = weekdayRates(habits, idx, addDays(today, -83), today, today);
  const bestDay = bestWeekday(wdRates);
  const firmest = [...perHabit].filter((p) => p.rate.scheduled > 0).sort((a, b) => b.rate.rate - a.rate.rate)[0];
  const topStreak = [...perHabit].sort((a, b) => b.streak.current - a.streak.current)[0];

  const heatHabits = useMemo(
    () => (heatHabit === 'todos' ? habits : habits.filter((h) => h.id === heatHabit)),
    [habits, heatHabit],
  );
  const rateFor = useCallback((d: ISODate) => dayRate(heatHabits, idx, d, today), [heatHabits, idx, today]);

  return (
    <div className="page progress">
      <header>
        <p className="eyebrow">Tu evolución</p>
        <h1 className="page-title">Progreso</h1>
      </header>

      <div className="progress-controls">
        <Segmented label="Periodo" options={KINDS} value={kind} onChange={setKind} />
        <div className="period-nav">
          <button
            className="icon-btn"
            aria-label="Periodo anterior"
            onClick={() => setAnchor(shiftPeriod(period, -1).from)}
          >
            <ChevronLeft size={18} />
          </button>
          <span className="period-label">{period.label}</span>
          <button
            className="icon-btn"
            aria-label="Periodo siguiente"
            disabled={!canNext}
            onClick={() => setAnchor(shiftPeriod(period, 1).from)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      {/* Resumen */}
      <section className="summary card">
        <ProgressRing value={total.rate} size={148} stroke={8} label={`Cumplimiento ${formatPercent(total.rate)}`}>
          <div className="summary-num">
            <CountUp key={period.from + kind} value={total.rate * 100} />
            <span>%</span>
          </div>
        </ProgressRing>
        <dl className="summary-stats">
          <div>
            <dt>Cumplidos</dt>
            <dd>
              <CountUp value={total.done} /> <small>de {formatInt(total.scheduled)}</small>
            </dd>
          </div>
          <div>
            <dt>Racha más larga hoy</dt>
            <dd>
              <CountUp value={topStreak?.streak.current ?? 0} /> <small>días</small>
            </dd>
          </div>
        </dl>
      </section>

      <Result habits={habits} idx={idx} period={period} today={today} />

      <section>
        <h2 className="section-title">Tus hábitos</h2>
        {habits.length === 0 ? (
          <p className="muted">
            Todavía no tenés hábitos. <Link to="/habitos/nuevo">Creá el primero</Link>.
          </p>
        ) : (
          <Board habits={habits} idx={idx} period={period} today={today} />
        )}
      </section>

      <Growth habits={habits} idx={idx} period={period} today={today} />

      <BodyProgress today={today} />

      <LateNight habits={habits} logs={logs} from={period.from} to={period.to < today ? period.to : today} />

      {/* Frases con palabras clave que se encienden al hacer scroll */}
      {(bestDay || firmest) && (
        <section className="insights">
          {bestDay && (
            <p>
              Tu mejor día es el <GoldHighlight>{WEEKDAY_NAME[bestDay]}</GoldHighlight>: cumplís el{' '}
              <GoldHighlight>{formatPercent(wdRates[bestDay].rate)}</GoldHighlight> de lo que te toca.
            </p>
          )}
          {firmest && firmest.rate.rate > 0 && (
            <p>
              Tu hábito más firme en este periodo es <GoldHighlight>{firmest.habit.name}</GoldHighlight>.
            </p>
          )}
        </section>
      )}

      <section>
        <h2 className="section-title">Tendencia</h2>
        <div className="card chart-card">
          <BarTrend key={period.from + kind} bars={bars} />
        </div>
      </section>

      {active.some(isTracked) && (
        <section>
          <h2 className="section-title">Cuánto llevás</h2>
          <div className="qty-list">
            {active.filter((h) => isTracked(h) && trackingOf(h) !== 'checklist').map((h) => {
              const t = totals(h, logs, period.from, period.to);
              const prev = previousSlice(period, today);
              const before = totals(h, logs, prev.from, prev.to);
              if (!t.measured && !before.measured) return null;
              const sleep = trackingOf(h) === 'sleep';
              const value = sleep ? Math.round(t.average * 10) / 10 : t.total;
              const diff = Math.round((value - (sleep ? before.average : before.total)) * 10) / 10;
              return (
                <Link
                  key={h.id}
                  to={`/registro/${h.id}`}
                  className="qty-card card"
                  style={{ '--habit': h.color } as React.CSSProperties}
                >
                  <span className="habit-icon" aria-hidden>
                    <Icon name={h.icon} size={20} />
                  </span>
                  <span>
                    <strong>
                      {withUnit(value, unitOf(h))}
                      {sleep && ' por noche'}
                    </strong>
                    <small>
                      {h.name} · {withUnit(t.days, 'días')}
                      {before.measured > 0 && t.measured > 0 && diff !== 0 && (
                        <span className={diff > 0 ? 'tx-full' : 'tx-miss'}>
                          {' '}
                          · {diff > 0 ? '+' : '−'}
                          {formatQty(Math.abs(diff))} que el periodo anterior
                        </span>
                      )}
                    </small>
                  </span>
                  <ChevronRight size={18} aria-hidden />
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {perHabit.length > 0 && (
        <section>
          <h2 className="section-title">Rachas</h2>
          <p className="section-note">
            Regla: <em>nunca fallar dos veces</em>. Un fallo suelto no rompe la racha; dos seguidos, sí.
          </p>
          <ul className="streaks card">
            {perHabit
              .slice()
              .sort((a, b) => b.streak.current - a.streak.current)
              .map(({ habit: h, streak }) => (
                <li key={h.id}>
                  <span className="streak-icon" style={{ color: h.color }}>
                    <Icon name={h.icon} size={18} />
                  </span>
                  <span className="streak-name">
                    {h.name}
                    {streak.atRisk && (
                      <span className="streak-risk">
                        <ShieldAlert size={12} aria-hidden /> Hoy no podés fallar
                      </span>
                    )}
                  </span>
                  <span className="streak-now" title="Racha actual">
                    <Flame size={15} aria-hidden className={streak.current > 0 ? 'lit' : ''} />
                    <CountUp value={streak.current} />
                  </span>
                  <span className="streak-best" title="Mejor racha">
                    <Trophy size={13} aria-hidden /> {formatInt(streak.best)}
                  </span>
                </li>
              ))}
          </ul>
        </section>
      )}

      {cats.length > 0 && (
        <section>
          <h2 className="section-title">Por categoría</h2>
          <div className="card cat-list">
            {cats.map((c) => (
              <HBar key={c.category + period.from + kind} label={CATEGORY_LABEL[c.category]} value={c.rate.rate} />
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="section-title">Mejor día de la semana</h2>
        <p className="section-note">Últimas 12 semanas.</p>
        <div className="card chart-card">
          <BarTrend
            height={90}
            bars={([1, 2, 3, 4, 5, 6, 7] as Weekday[]).map((w) => ({
              key: String(w),
              label: WEEKDAY_SHORT[w],
              value: wdRates[w].scheduled ? wdRates[w].rate : null,
              highlight: w === bestDay,
            }))}
          />
        </div>
      </section>

      <section>
        <h2 className="section-title">Último año</h2>
        <div className="chips heat-chips">
          <button
            className={'chip' + (heatHabit === 'todos' ? ' is-on' : '')}
            aria-pressed={heatHabit === 'todos'}
            onClick={() => setHeatHabit('todos')}
          >
            Todos
          </button>
          {habits.map((h) => (
            <button
              key={h.id}
              className={'chip' + (heatHabit === h.id ? ' is-on' : '')}
              aria-pressed={heatHabit === h.id}
              onClick={() => setHeatHabit(h.id)}
            >
              {h.name}
            </button>
          ))}
        </div>
        <div className="card chart-card">
          <Heatmap key={heatHabit} end={today} rateFor={rateFor} />
        </div>
      </section>
    </div>
  );
}

function HBar({ label, value }: { label: string; value: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  return (
    <div className="hbar" ref={ref}>
      <span className="hbar-label">{label}</span>
      <span className="hbar-track">
        <motion.span
          className="hbar-fill"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: inView ? value : 0 }}
          transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
        />
      </span>
      <span className="hbar-pct">{formatPercent(value)}</span>
    </div>
  );
}
