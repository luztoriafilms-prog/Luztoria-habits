import { AnimatePresence, motion } from 'framer-motion';
import { Coffee, Minus, Pause, Play, Plus, RotateCcw, Settings2, SkipForward, Target } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../../db/schema';
import { setSetting } from '../../db/actions';
import type { Project } from '../../db/types';
import { dailyMinutes, focusTotals, formatClock, formatDuration, type PomodoroConfig } from '../../domain/focus';
import { formatInt } from '../../domain/format';
import { BarTrend } from '../../components/charts/BarTrend';
import { CountUp } from '../../components/motion/CountUp';
import { useToday } from '../../hooks/useToday';
import { HABIT_COLORS } from '../habits/constants';
import { useTimer } from './useTimer';
import './focus.css';

const PHASE_LABEL = { focus: 'Foco', short: 'Descanso corto', long: 'Descanso largo' };
const R = 130;
const C = 2 * Math.PI * R;

export function FocusPage() {
  const today = useToday();
  const { cfg, state, remaining, total, start, pause, reset, skip, setProject } = useTimer();
  const projects = useLiveQuery(() => db.projects.where('archived').equals(0).toArray(), []);
  const sessions = useLiveQuery(() => db.focusSessions.toArray(), []);
  const [showCfg, setShowCfg] = useState(false);
  const [newProject, setNewProject] = useState<string | null>(null);

  const progress = total ? 1 - remaining / total : 0;
  const isFocus = state?.phase !== 'short' && state?.phase !== 'long';
  const totals = focusTotals(sessions ?? [], today);
  const days = dailyMinutes(sessions ?? [], today, 14);
  const maxDay = Math.max(60, ...days.map((d) => d.minutes));
  const month = today.slice(0, 7);
  const perProject = (projects ?? [])
    .map((p) => ({
      p,
      min: (sessions ?? []).filter((s) => s.projectId === p.id && s.date.startsWith(month)).reduce((a, s) => a + s.minutes, 0),
    }))
    .filter((x) => x.min > 0)
    .sort((a, b) => b.min - a.min);
  const noProject = (sessions ?? []).filter((s) => !s.projectId && s.date.startsWith(month)).reduce((a, s) => a + s.minutes, 0);
  const maxProject = Math.max(1, noProject, ...perProject.map((x) => x.min));

  const addProject = async () => {
    const name = newProject?.trim();
    if (!name) return setNewProject(null);
    const p: Project = {
      id: crypto.randomUUID(),
      name,
      color: HABIT_COLORS[(projects?.length ?? 0) % HABIT_COLORS.length],
      archived: 0,
      updatedAt: Date.now(),
    };
    await db.projects.add(p);
    setProject(p.id);
    setNewProject(null);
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
          <button className="icon-btn big" onClick={() => void reset()} aria-label="Reiniciar">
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
          <button className="icon-btn big" onClick={skip} aria-label="Saltar a la siguiente fase">
            <SkipForward size={20} />
          </button>
        </div>
      </section>

      {/* Proyecto */}
      <section className="focus-projects">
        <span className="eyebrow">Proyecto</span>
        <div className="chips">
          <button
            className={'chip' + (!state?.projectId ? ' is-on' : '')}
            aria-pressed={!state?.projectId}
            onClick={() => setProject(undefined)}
          >
            Sin proyecto
          </button>
          {projects?.map((p) => (
            <button
              key={p.id}
              className={'chip' + (state?.projectId === p.id ? ' is-on' : '')}
              aria-pressed={state?.projectId === p.id}
              onClick={() => setProject(p.id)}
            >
              <i className="proj-dot" style={{ background: p.color }} /> {p.name}
            </button>
          ))}
          {newProject === null ? (
            <button className="chip" onClick={() => setNewProject('')}>
              <Plus size={14} /> Proyecto
            </button>
          ) : (
            <form
              className="proj-add"
              onSubmit={(e) => {
                e.preventDefault();
                void addProject();
              }}
            >
              <input
                autoFocus
                value={newProject}
                onChange={(e) => setNewProject(e.target.value)}
                onBlur={() => void addProject()}
                placeholder="Documental, cliente…"
              />
            </form>
          )}
        </div>
      </section>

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
        <h2 className="section-title">Tu foco</h2>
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

        {(perProject.length > 0 || noProject > 0) && (
          <div className="card cat-list" style={{ marginTop: 10 }}>
            <p className="chart-caption">Por proyecto este mes</p>
            {perProject.map(({ p, min }) => (
              <ProjectBar key={p.id} name={p.name} color={p.color} min={min} max={maxProject} />
            ))}
            {noProject > 0 && <ProjectBar name="Sin proyecto" color="#7d786f" min={noProject} max={maxProject} />}
          </div>
        )}

        {sessions && sessions.length === 0 && (
          <p className="muted" style={{ marginTop: 14 }}>
            Cuando termines tu primer pomodoro, aquí vas a ver tus minutos de foco.
          </p>
        )}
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
