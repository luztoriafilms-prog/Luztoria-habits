import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { db } from '../../db/schema';
import type { Exercise, Habit, HabitLog, ISODate } from '../../db/types';
import { dateRange, formatLongDate, toISODate, weekday } from '../../domain/dates';
import { isOut, missingOn } from '../../domain/gaps';
import { dayStatus, indexLogs, periodOf, shiftPeriod, type PeriodKind } from '../../domain/stats';
import {
  amountOf,
  formatQty,
  isTracked,
  isWorkout,
  muscleLabel,
  routineLabel,
  routineTimes,
  studyBreakdown,
  totalReps,
  totals,
  trackingOf,
  formatTime,
  checkedOf,
  unitOf,
  withUnit,
} from '../../domain/tracking';
import { BarTrend, type Bar } from '../../components/charts/BarTrend';
import { CountUp } from '../../components/motion/CountUp';
import { MonthCalendar, type CalendarCell } from '../../components/ui/MonthCalendar';
import { Segmented } from '../../components/ui/Segmented';
import { useToday } from '../../hooks/useToday';
import { paceOf, perPageText } from '../../domain/reading';
import { ReadingStats, type Bucket } from './ReadingStats';
import { LogSheet } from './LogSheet';
import '../progress/progress.css';
import '../habits/habits.css';
import './log.css';

const KINDS: { value: PeriodKind; label: string }[] = [
  { value: 'semana', label: 'Semana' },
  { value: 'mes', label: 'Mes' },
  { value: 'año', label: 'Año' },
];

/** Historial de un hábito: totales por semana, mes y año, calendario y detalle por día. */
export function LogPage() {
  const { id = '' } = useParams();
  const data = useLiveQuery(
    async () => ({
      habit: await db.habits.get(id),
      logs: await db.habitLogs.where('habitId').equals(id).toArray(),
    }),
    [id],
  );
  if (!data) return <div className="page" />;
  if (!data.habit)
    return (
      <div className="page">
        <p className="muted">
          Ese hábito no existe. <Link to="/habitos">Volver a Hábitos</Link>
        </p>
      </div>
    );
  return <Content habit={data.habit} logs={data.logs} />;
}

function exerciseText(e: Exercise): string {
  const count = e.reps ? `${e.sets ?? 1}×${e.reps}` : e.sets ? `${e.sets} series` : '';
  return [e.name, count, e.weight && `${formatQty(e.weight)} kg`].filter(Boolean).join(' ');
}

function Content({ habit, logs }: { habit: Habit; logs: HabitLog[] }) {
  const today = useToday();
  const navigate = useNavigate();
  const [kind, setKind] = useState<PeriodKind>('semana');
  const [anchor, setAnchor] = useState<ISODate>(today);
  const [open, setOpen] = useState<ISODate | null>(null);
  const workout = isWorkout(habit);
  const kindOf = trackingOf(habit);
  const sleep = kindOf === 'sleep';
  const tracked = isTracked(habit);
  const unit = unitOf(habit);
  const period = periodOf(kind, anchor);
  const canNext = shiftPeriod(period, 1).from <= today;
  const t = totals(habit, logs, period.from, period.to);
  const periodKey = period.from + kind;

  const buckets = useMemo((): Bucket[] => {
    const year = Number(period.from.slice(0, 4));
    return kind === 'año'
        ? Array.from({ length: 12 }, (_, m) => {
            const from = toISODate(new Date(year, m, 1));
            return { key: from, label: 'EFMAMJJASOND'[m], from, to: toISODate(new Date(year, m + 1, 0)) };
          })
        : dateRange(period.from, period.to).map((d) => ({
            key: d,
            label: kind === 'semana' ? 'LKMJVSD'[weekday(d) - 1] : String(Number(d.slice(8))),
            from: d,
            to: d,
          }));
  }, [kind, period.from, period.to]);

  const bars = useMemo((): Bar[] => {
    const points = buckets.map((b) => ({ ...b, n: totals(habit, logs, b.from, b.to).total }));
    // En semana y mes la barra llena es la meta, o el mejor día si la pasaste.
    const goal = kind === 'año' ? 0 : (habit.target?.value ?? 0);
    const max = Math.max(goal, ...points.map((p) => p.n), 1);
    return points.map((p) => ({
      key: p.key,
      label: p.label,
      value: p.n / max,
      title: `${p.label}: ${withUnit(p.n, unit)}`,
      amount: p.n ? formatQty(p.n) : '',
      future: p.key > today,
      highlight: p.key === today,
    }));
  }, [kind, buckets, habit, logs, unit, today]);

  const cells = useMemo(() => {
    const m = new Map<ISODate, CalendarCell>();
    const idx = indexLogs(logs);
    // Días que tocaban y no se hicieron, en rojo.
    if (habit.createdAt <= today)
      for (const d of dateRange(habit.createdAt, today))
        if (missingOn(habit, d) === 'all') m.set(d, { text: '–', level: 'out' });
        else if (dayStatus(idx, habit, d, today) === 'miss') m.set(d, { text: '✕', level: 'miss' });
    for (const l of logs) {
      const n = tracked ? amountOf(habit, l) : null;
      m.set(l.date, { text: n === null ? (l.level === 'fail' ? '✕' : '✓') : formatQty(n), level: l.level === 'fail' ? 'miss' : l.level });
    }
    return m;
  }, [logs, habit, today, tracked]);

  const days = logs
    .filter((l) => l.date >= period.from && l.date <= period.to)
    .sort((a, b) => b.date.localeCompare(a.date));
  const times = workout ? routineTimes(logs) : [];

  return (
    <div className="page progress">
      <button className="back-link log-back" onClick={() => navigate(-1)}>
        <ArrowLeft size={16} aria-hidden /> Volver
      </button>
      <header>
        <p className="eyebrow">Historial</p>
        <h1 className="page-title">{habit.name}</h1>
      </header>

      <div className="progress-controls">
        <Segmented
          label="Periodo"
          options={KINDS}
          value={kind}
          onChange={(k) => {
            setKind(k);
            setAnchor(today);
          }}
        />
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

      <section className="card reg-total">
        <p>
          <span className="reg-big">
            {sleep ? (
              formatQty(Math.round(t.average * 10) / 10)
            ) : (
              <CountUp key={periodKey} value={tracked ? t.total : t.days} />
            )}
          </span>
          {sleep ? 'horas por noche, en promedio' : tracked ? `${unit} en total` : 'días cumplidos'}
        </p>
        <dl>
          <div>
            <dt>{workout ? 'Entrenos' : sleep ? 'Noches logradas' : 'Días'}</dt>
            <dd>{formatQty(t.days)}</dd>
          </div>
          <div>
            <dt>Con lo mínimo</dt>
            <dd>{formatQty(t.minimum)}</dd>
          </div>
          {t.measured > 0 && !sleep && tracked && (
            <div>
              <dt>Promedio</dt>
              <dd>{formatQty(Math.round(t.average * 10) / 10)}</dd>
            </div>
          )}
        </dl>
      </section>

      {tracked && (
        <section>
          <h2 className="section-title">{kind === 'año' ? 'Por mes' : 'Por día'}</h2>
          <div className="card chart-card">
            <BarTrend key={periodKey} bars={bars} />
          </div>
        </section>
      )}

      {kindOf === 'reading' && <ReadingStats logs={logs} period={period} today={today} buckets={buckets} />}

      {kindOf === 'study' && <StudyTable logs={logs} from={period.from} to={period.to} />}

      {times.length > 0 && (
        <section>
          <h2 className="section-title">Cuánto te demora cada uno</h2>
          <ul className="reg-times card">
            {times.map((r) => (
              <li key={r.id}>
                <span>
                  {routineLabel(r.id)} <small>· {withUnit(r.times, 'veces')}</small>
                </span>
                <b>{r.avg ? `${formatQty(Math.round(r.avg))} min` : 'Sin tiempo'}</b>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="section-title">Calendario</h2>
        {<p className="section-note">Tocá un día para anotarlo o corregirlo.</p>}
        <div className="card">
          <MonthCalendar max={today} cells={cells} onSelect={setOpen} />
        </div>
        {[...cells.values()].some((c) => c.level === 'out') && <p className="section-note tx-out">En azul, los días que no tenías: no cuentan en contra.</p>}
      </section>

      <section>
        <h2 className="section-title">Día por día</h2>
        {days.length === 0 ? (
          <p className="muted">Nada anotado en este periodo.</p>
        ) : (
          <ul className="reg-days card">
            {days.map((l) => {
              const n = amountOf(habit, l);
              return (
                <li key={l.date}>
                  <button
                    className={'reg-day' + ' lvl-' + l.level}
                    onClick={() => setOpen(l.date)}
                  >
                    <span>
                      {formatLongDate(l.date)}
                      <LogDetail log={l} habit={habit} />
                    </span>
                    <b>{tracked && n !== null ? withUnit(n, unit) : l.level === 'full' ? 'Completo' : l.level === 'fail' ? 'No alcanzó' : 'Mínimo'}</b>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {open && <LogSheet key={open} habit={habit} date={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function LogDetail({ log, habit }: { log: HabitLog; habit: Habit }) {
  const w = log.workout;
  const reps = w ? totalReps(w.exercises) : 0;
  const gone = (habit.items ?? []).filter((i) => isOut(i, log.date)).map((i) => i.name);
  const names = checkedOf(habit, log).map((id) => habit.items?.find((i) => i.id === id)?.name);
  return (
    <>
      {log.study?.map((s) => (
        <small key={s.id}>
          {s.area}: {s.topic} · {formatQty(s.minutes)} min{s.note && ` · “${s.note}”`}
        </small>
      ))}
      {log.reading?.map((s) => (
        <small key={s.id}>
          {s.title}: página {formatQty(s.from)} a {formatQty(s.to)}
          {s.minutes ? ` · ${formatQty(s.minutes)} min · ${perPageText(paceOf([s]))}` : ''}
          {s.note && ` · “${s.note}”`}
        </small>
      ))}
      {log.sleep && (
        <small>
          De {formatTime(log.sleep.bed)} a {formatTime(log.sleep.wake)}
        </small>
      )}
      {names.length > 0 && <small>{names.join(', ')}</small>}
      {gone.length > 0 && <small className="tx-out">No tenía: {gone.join(', ')}</small>}
      {w && (
        <small>
          {routineLabel(w.routine)}
          {w.muscles.length > 0 && `: ${w.muscles.map((m) => muscleLabel(m).toLowerCase()).join(', ')}`}
        </small>
      )}
      {w && w.exercises.length > 0 && (
        <small>
          {w.exercises.map(exerciseText).join(' · ')}
          {reps > 0 && ` (${withUnit(reps, 'repeticiones')})`}
        </small>
      )}
      {log.note && <small>“{log.note}”</small>}
    </>
  );
}

/** Cuánto estudiaste de cada área y tema en el periodo. */
function StudyTable({ logs, from, to }: { logs: HabitLog[]; from: ISODate; to: ISODate }) {
  const areas = studyBreakdown(logs, from, to);
  if (!areas.length) return null;
  const max = areas[0].minutes;
  return (
    <section>
      <h2 className="section-title">Por tema</h2>
      <ul className="card study-table">
        {areas.map((a) => (
          <li key={a.name}>
            <div>
              <strong>{a.name}</strong>
              <b>{withUnit(a.minutes, 'minutos')}</b>
            </div>
            <span className="study-bar" style={{ width: `${(a.minutes / max) * 100}%` }} aria-hidden />
            {a.topics.map((t) => (
              <div key={t.name} className="study-topic">
                <span>{t.name}</span>
                <span>{formatQty(t.minutes)} min</span>
              </div>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}
