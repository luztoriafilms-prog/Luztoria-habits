import { AnimatePresence, motion } from 'framer-motion';
import { Check, Coffee, Minus, Pause, Play, Plus, RotateCcw, Settings2, SkipForward, Target } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { db } from '../../db/schema';
import { setSetting } from '../../db/actions';
import type { Habit, ISODate } from '../../db/types';
import { addDays, formatLongDate, weekStart } from '../../domain/dates';
import { byActivity, canFocus, dailyMinutes, focusTotals, formatClock, formatDuration, timeEntries, type PomodoroConfig } from '../../domain/focus';
import { formatInt } from '../../domain/format';
import { BarTrend } from '../../components/charts/BarTrend';
import { CountUp } from '../../components/motion/CountUp';
import { useToday } from '../../hooks/useToday';
import { trackingOf, withUnit } from '../../domain/tracking';
import { Segmented } from '../../components/ui/Segmented';
import { LogSheet } from '../log/LogSheet';
import { TargetPicker } from './TargetPicker';
import { useTimer } from './useTimer';
import './focus.css';

const PHASE_LABEL = { focus: 'Foco', short: 'Descanso corto', long: 'Descanso largo' };
const SPANS = [
  { value: 'hoy' as const, label: 'Hoy' },
  { value: 'semana' as const, label: 'Semana' },
  { value: 'mes' as const, label: 'Mes' },
];
const R = 130;
const C = 2 * Math.PI * R;

export function FocusPage() {
  const today = useToday();
  const { cfg, state, remaining, total, done, added, start, pause, reset, skip, setTarget } = useTimer();
  const data = useLiveQuery(
    async () => ({
      habits: await db.habits.orderBy('order').toArray(),
      logs: await db.habitLogs.toArray(),
      sessions: await db.focusSessions.toArray(),
      projects: await db.projects.toArray(),
    }),
    [],
  );
  const [showCfg, setShowCfg] = useState(false);
  const [span, setSpan] = useState<'hoy' | 'semana' | 'mes'>('semana');
  const [pagesFor, setPagesFor] = useState<{ habit: Habit; date: ISODate } | null>(null);
  const entries = useMemo(() => (data ? timeEntries(data.habits, data.logs, data.sessions, data.projects) : []), [data]);

  const progress = total ? 1 - remaining / total : 0;
  const isFocus = state?.phase !== 'short' && state?.phase !== 'long';
  const { habits, logs, sessions, projects } = data ?? { habits: [], logs: [], sessions: [], projects: [] };
  const totals = focusTotals(entries, today);
  const days = dailyMinutes(entries, today, 14);
  const maxDay = Math.max(60, ...days.map((d) => d.minutes));
  const list = byActivity(entries, span === 'hoy' ? today : span === 'semana' ? weekStart(today) : today.slice(0, 7) + '-01', today);

  const targetHabit = habits.find((h) => h.id === state?.habitId);
  const targetName = targetHabit ? [targetHabit.name, state?.topic].filter(Boolean).join(': ') : projects.find((p) => p.id === state?.projectId && !p.archived)?.name;

  // Lecturas de esta semana a las que les faltan las páginas: la más reciente.
  const waiting = sessions.filter((s) => s.pending && s.date >= addDays(today, -7)).sort((a, b) => b.date.localeCompare(a.date));
  const reading = habits.find((h) => h.id === waiting[0]?.habitId);
  const pending = reading && {
    date: waiting[0].date,
    minutes: waiting.filter((s) => s.date === waiting[0].date && s.habitId === reading.id).reduce((a, s) => a + s.minutes, 0),
  };

  const setCfg = (patch: Partial<PomodoroConfig>) => void setSetting('pomodoro', { ...cfg, ...patch });

  return (
    <div className="page focus">
      <header>
        <p className="eyebrow">Trabajo profundo</p>
        <h1 className="page-title">Focus</h1>
      </header>

      <section className={'timer' + (isFocus ? '' : ' is-break')} aria-label="Temporizador">
        <div className="timer-ring">
          <svg viewBox="0 0 300 300" aria-hidden>
            <circle cx="150" cy="150" r={R} className="timer-track" />
            <motion.circle
              cx="150"
              cy="150"
              r={R}
              className="timer-arc"
              strokeDasharray={C}
              animate={{ strokeDashoffset: C * (1 - progress) }}
              transition={{ duration: 0.3, ease: 'linear' }}
            />
          </svg>
          <div className="timer-center">
            <span className="timer-phase">
              {isFocus ? <Target size={14} aria-hidden /> : <Coffee size={14} aria-hidden />}
              {state ? PHASE_LABEL[state.phase] : 'Foco'}
            </span>
            <span className="timer-clock" role="timer" aria-live="off">
              {formatClock(remaining)}
            </span>
            <span className="timer-cycle" aria-label={`Pomodoro ${(state?.cycle ?? 0) % cfg.longEvery} de ${cfg.longEvery}`}>
              {Array.from({ length: cfg.longEvery }, (_, i) => (
                <i key={i} className={i < (state?.cycle ?? 0) % cfg.longEvery ? 'on' : ''} />
              ))}
            </span>
          </div>
        </div>

        <div className="timer-controls">
          <button className="icon-btn big" onClick={() => void reset()} aria-label="Reiniciar, guardando lo que llevás">
            <RotateCcw size={20} />
          </button>
          {state?.running ? (
            <motion.button whileTap={{ scale: 0.94 }} className="play" onClick={pause} aria-label="Pausar">
              <Pause size={30} />
            </motion.button>
          ) : (
            <motion.button whileTap={{ scale: 0.94 }} className="play" onClick={start} aria-label="Empezar">
              <Play size={30} style={{ marginLeft: 3 }} />
            </motion.button>
          )}
          <button className="icon-btn big" onClick={() => void skip()} aria-label="Saltar a la siguiente fase">
            <SkipForward size={20} />
          </button>
        </div>
      </section>

      <button className="focus-for" onClick={() => document.querySelector('.focus-projects')?.scrollIntoView({ behavior: 'smooth' })}>
        {targetName ? (
          <>
            Se suma a <b>{targetName}</b> · cambiar
          </>
        ) : (
          'Elegir en qué vas a trabajar'
        )}
      </button>
      {state?.phase === 'focus' && done > 0 && (
        <button className="btn focus-finish" onClick={() => void reset()}>
          <Check size={16} aria-hidden /> Terminar y guardar {withUnit(done, 'minutos')}
        </button>
      )}
      {added && (!added.habit || trackingOf(added.habit) !== 'reading') && (
        <p className="focus-added" role="status">
          {added.habit ? `Sumé ${withUnit(added.minutes, 'minutos')} a ${added.habit.name}. Ya está en Hoy.` : `Guardé ${withUnit(added.minutes, 'minutos')} de foco.`}
        </p>
      )}
      {reading && pending && (
        <div className="card focus-pending" role="status">
          <span>
            <strong>Leíste {withUnit(pending.minutes, 'minutos')}</strong>
            <small>Falta anotar hasta qué página llegaste{pending.date !== today && ` el ${formatLongDate(pending.date)}`}.</small>
          </span>
          <button className="btn btn-gold btn-sm" onClick={() => setPagesFor({ habit: reading, date: pending.date })}>
            Anotar páginas
          </button>
        </div>
      )}
      {pagesFor && <LogSheet {...pagesFor} onClose={() => setPagesFor(null)} />}

      <TargetPicker
        habits={habits.filter((h) => !h.archived && canFocus(h))}
        projects={projects.filter((x) => !x.archived)}
        logs={logs}
        state={state}
        onPick={setTarget}
      />

      <button className="cfg-toggle" onClick={() => setShowCfg((s) => !s)} aria-expanded={showCfg}>
        <Settings2 size={15} /> {cfg.focus}/{cfg.short} · descanso largo de {cfg.long} cada {cfg.longEvery}
      </button>
      <AnimatePresence initial={false}>
        {showCfg && (
          <motion.div
            className="card cfg"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
          >
            {(
              [
                ['focus', 'Foco', 5, 120, 5],
                ['short', 'Descanso corto', 1, 30, 1],
                ['long', 'Descanso largo', 5, 60, 5],
                ['longEvery', 'Largo cada', 2, 8, 1],
              ] as const
            ).map(([key, label, min, max, step]) => (
              <div key={key} className="stepper">
                <span>{label}</span>
                <button className="icon-btn" aria-label={`Menos ${label}`} disabled={cfg[key] <= min} onClick={() => setCfg({ [key]: cfg[key] - step })}>
                  <Minus size={14} />
                </button>
                <b>
                  {cfg[key]}
                  <small>{key === 'longEvery' ? ' pomodoros' : ' min'}</small>
                </b>
                <button className="icon-btn" aria-label={`Más ${label}`} disabled={cfg[key] >= max} onClick={() => setCfg({ [key]: cfg[key] + step })}>
                  <Plus size={14} />
                </button>
              </div>
            ))}
            <p className="muted" style={{ fontSize: 12, margin: 0 }}>
              Los cambios aplican desde el próximo pomodoro.
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Registro */}
      <section>
        <h2 className="section-title">Tu tiempo</h2>
        <div className="focus-totals">
          {(
            [
              ['Hoy', totals.today],
              ['Semana', totals.week],
              ['Mes', totals.month],
            ] as const
          ).map(([label, min]) => (
            <div key={label} className="card">
              <span>{label}</span>
              <strong>
                {min >= 60 ? (
                  <>
                    <CountUp value={Math.floor(min / 60)} />
                    <small> h </small>
                    <CountUp value={min % 60} />
                    <small> min</small>
                  </>
                ) : (
                  <>
                    <CountUp value={min} />
                    <small> min</small>
                  </>
                )}
              </strong>
            </div>
          ))}
        </div>

        <div className="card chart-card" style={{ marginTop: 10 }}>
          <p className="chart-caption">Últimos 14 días</p>
          <BarTrend
            height={110}
            bars={days.map((d, i) => ({
              key: d.date,
              label: i % 2 === 1 || i === days.length - 1 ? String(Number(d.date.slice(8))) : '',
              value: d.minutes / maxDay,
              highlight: d.date === today,
            }))}
          />
        </div>

        <div className="card cat-list" style={{ marginTop: 10 }}>
          <div className="focus-by">
            <p className="chart-caption">En qué se fue</p>
            <Segmented label="Periodo" options={SPANS} value={span} onChange={setSpan} />
          </div>
          {list.length === 0 && <p className="muted">Todavía no hay tiempo anotado.</p>}
          {list.map((x) => (
            <ProjectBar key={x.key} name={x.name} color={x.color} min={x.minutes} max={list[0].minutes} />
          ))}
        </div>
        <p className="focus-note">Suma Focus, los cronómetros y los minutos que anotás en cada hábito, incluido el entreno.</p>
      </section>
    </div>
  );
}

function ProjectBar({ name, color, min, max }: { name: string; color: string; min: number; max: number }) {
  return (
    <div className="hbar">
      <span className="hbar-label">{name}</span>
      <span className="hbar-track">
        <motion.span
          className="hbar-fill"
          style={{ background: color }}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: min / max }}
          transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
        />
      </span>
      <span className="hbar-pct" title={`${formatInt(min)} minutos`}>
        {formatDuration(min)}
      </span>
    </div>
  );
}
