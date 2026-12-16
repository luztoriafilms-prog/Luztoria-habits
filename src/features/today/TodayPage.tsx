import { motion } from 'framer-motion';
import { ArrowUpRight, NotebookPen, Timer } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { db } from '../../db/schema';
import { toggleLog } from '../../db/actions';
import type { Habit, LogLevel } from '../../db/types';
import { formatLongDate, greeting, today } from '../../domain/dates';
import { dayProgress, habitsForDay } from '../../domain/schedule';
import { ProgressRing } from '../../components/charts/ProgressRing';
import { CountUp } from '../../components/motion/CountUp';
import { useProfileName } from '../../hooks/useSettings';
import { useNow } from '../../hooks/useToday';
import { Logo } from '../../components/brand/Logo';
import { HAPTIC, vibrate } from '../../hooks/haptics';
import { hasDetail, isTracked, isWorkout, nextRoutine } from '../../domain/tracking';
import { LogSheet } from '../log/LogSheet';
import { HabitRow } from './HabitRow';
import { VisionStrip } from './VisionStrip';
import { Nudges } from './Nudges';
import './today.css';

export function TodayPage() {
  const now = useNow();
  const date = today(now);
  const name = useProfileName();
  const habits = useLiveQuery(() => db.habits.where('archived').equals(0).toArray(), []);
  const logs = useLiveQuery(() => db.habitLogs.where('date').equals(date).toArray(), [date]);

  const [openId, setOpenId] = useState<string | null>(null);
  const workoutIds = (habits ?? []).filter(isWorkout).map((h) => h.id);
  const workoutLogs = useLiveQuery(
    () => db.habitLogs.where('habitId').anyOf(workoutIds).toArray(),
    [workoutIds.join()],
  );

  if (!habits || !logs) return <div className="page" />;

  const todays = habitsForDay(habits, date);
  const byHabit = new Map(logs.map((l) => [l.habitId, l]));
  const progress = dayProgress(todays, logs);
  const doneCount = todays.filter((h) => byHabit.has(h.id)).length;

  const openHabit = habits.find((h) => h.id === openId);

  const mark = async (h: Habit, level: LogLevel) => {
    const log = byHabit.get(h.id);
    // Si hay algo anotado, un toque abre el detalle en vez de borrarlo.
    if (log && hasDetail(h, log)) {
      setOpenId(h.id);
      return null;
    }
    const value = level === 'full' && !isWorkout(h) ? h.target?.value : undefined;
    const result = await toggleLog(h.id, date, level, value);
    // Entrenos y versiones mínimas: preguntar de una qué se hizo.
    if (result && isTracked(h) && (isWorkout(h) || level === 'minimum')) setOpenId(h.id);
    vibrate(result === null ? HAPTIC.undo : level === 'full' ? HAPTIC.complete : HAPTIC.minimum);
    return result;
  };

  return (
    <div className="page today">
      <header className="today-head">
        <Logo height={22} className="mobile-only today-logo" />
        <motion.p
          className="eyebrow"
          initial={{ opacity: 0, letterSpacing: '0.4em' }}
          animate={{ opacity: 1, letterSpacing: '0.18em' }}
          transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
        >
          {formatLongDate(date)}
        </motion.p>
        <h1 className="page-title">
          {greeting(now)}, <em className="today-name">{name}</em>
        </h1>
      </header>

      <VisionStrip date={date} />
      <Nudges date={date} />

      <section className="today-ring" aria-label="Avance de hoy">
        <ProgressRing
          value={progress}
          size={232}
          stroke={9}
          label={`${doneCount} de ${todays.length} hábitos completos`}
        >
          <div>
            <div className="ring-number">
              <CountUp value={progress * 100} />
              <span className="ring-pct">%</span>
            </div>
            <div className="ring-caption">
              {doneCount} de {todays.length} {todays.length === 1 ? 'hábito' : 'hábitos'}
            </div>
          </div>
        </ProgressRing>
        {todays.length > 0 && progress === 1 && (
          <motion.p
            className="today-cheer"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
          >
            Día completo. Así se construye.
          </motion.p>
        )}
      </section>

      <section aria-labelledby="hoy-habitos">
        <div className="today-list-head">
          <h2 id="hoy-habitos" className="section-title">
            Hábitos de hoy
          </h2>
          <span className="today-hint">Tocá para completar · mantené presionado para la versión mínima</span>
        </div>

        {todays.length === 0 ? (
          <div className="card today-empty">
            <p>Hoy no te toca ningún hábito.</p>
            <Link to="/habitos/nuevo" className="btn btn-gold">
              Crear un hábito
            </Link>
          </div>
        ) : (
          <ul className="habit-list">
            {todays.map((h) => (
              <HabitRow
                key={h.id}
                habit={h}
                log={byHabit.get(h.id)}
                suggestion={
                  isWorkout(h) ? nextRoutine((workoutLogs ?? []).filter((l) => l.habitId === h.id), date) : undefined
                }
                onDetail={() => setOpenId(h.id)}
                onTap={() => mark(h, 'full')}
                onLongPress={() => mark(h, 'minimum')}
              />
            ))}
          </ul>
        )}
      </section>

      {openHabit && (
        <LogSheet key={openHabit.id + date} habit={openHabit} date={date} onClose={() => setOpenId(null)} />
      )}

      <section className="quick" aria-label="Accesos rápidos">
        <Link to="/journal" className="quick-card card">
          <NotebookPen size={22} strokeWidth={1.5} aria-hidden />
          <span>
            <strong>Journal</strong>
            <small>Ánimo, gratitud e intención</small>
          </span>
          <ArrowUpRight size={16} className="quick-arrow" aria-hidden />
        </Link>
        <Link to="/focus" className="quick-card card">
          <Timer size={22} strokeWidth={1.5} aria-hidden />
          <span>
            <strong>Focus</strong>
            <small>Pomodoro de 25 minutos</small>
          </span>
          <ArrowUpRight size={16} className="quick-arrow" aria-hidden />
        </Link>
      </section>
    </div>
  );
}
