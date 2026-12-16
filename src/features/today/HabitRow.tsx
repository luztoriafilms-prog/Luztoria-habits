import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, Link2, PenLine, Timer } from 'lucide-react';
import { useState } from 'react';
import type { Habit, HabitLog, LogLevel } from '../../db/types';
import { Icon } from '../../components/ui/Icon';
import { Burst } from '../../components/motion/Burst';
import { useLongPress } from '../../hooks/useLongPress';
import { amountOf, formatQty, isTracked, isWorkout, routineLabel, unitOf, withUnit } from '../../domain/tracking';
import { clock, useWorkoutTimer } from '../log/useWorkoutTimer';
import '../log/log.css';

interface Props {
  habit: Habit;
  log: HabitLog | undefined;
  /** Rutina que toca hoy (solo entrenos) */
  suggestion?: string;
  onDetail: () => void;
  onTap: () => Promise<LogLevel | null>;
  onLongPress: () => Promise<LogLevel | null>;
}

const HOLD_MS = 500;

export function HabitRow({ habit, log, suggestion, onDetail, onTap, onLongPress }: Props) {
  const level = log?.level;
  const reduce = useReducedMotion();
  const [burstKey, setBurstKey] = useState(0);

  const fire = (result: LogLevel | null) => {
    if (result && !reduce) setBurstKey((k) => k + 1);
  };

  const { pressing, handlers } = useLongPress({
    delay: HOLD_MS,
    onTap: () => void onTap().then(fire),
    onLongPress: () => void onLongPress().then(fire),
  });

  const done = level === 'full';
  const minimum = level === 'minimum';
  const amount = log ? amountOf(habit, log) : null;
  const subtitle = minimum
    ? `Versión mínima · ${amount !== null ? withUnit(amount, unitOf(habit)) : log?.workout ? 'lo que pudiste' : habit.minimum}`
    : habit.target
      ? withUnit(amount ?? habit.target.value, unitOf(habit))
      : habit.minimum
        ? `Mínimo: ${habit.minimum}`
        : '';

  return (
    <motion.li
      layout="position"
      className={'habit-row' + (done ? ' is-done' : '') + (minimum ? ' is-minimum' : '')}
      style={{ '--habit': habit.color } as React.CSSProperties}
    >
      <div
        role="checkbox"
        tabIndex={0}
        aria-checked={done ? 'true' : minimum ? 'mixed' : 'false'}
        aria-label={`${habit.name}. ${done ? 'Completo' : minimum ? 'Versión mínima' : 'Pendiente'}. Enter para completar, M para versión mínima.`}
        className="habit-hit"
        {...handlers}
      >
        <motion.span
          className="habit-hold"
          aria-hidden
          initial={false}
          animate={{ scaleX: pressing ? 1 : 0, opacity: pressing ? 1 : 0 }}
          transition={{ duration: pressing ? HOLD_MS / 1000 : 0.15, ease: 'linear' }}
        />

        <span className="habit-icon" aria-hidden>
          <Icon name={habit.icon} size={20} />
        </span>

        <span className="habit-text">
          <span className="habit-name">{habit.name}</span>
          {subtitle && <span className="habit-sub">{subtitle}</span>}
          {habit.after && !level && (
            <span className="habit-after">
              <Link2 size={12} aria-hidden /> {habit.after}
            </span>
          )}
        </span>

        <span className="habit-check" aria-hidden>
          <AnimatePresence initial={false}>
            {level && (
              <motion.span
                key={level}
                className="habit-check-fill"
                initial={{ scale: 0.3, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.3, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 520, damping: 24 }}
              >
                {done ? <Check size={18} strokeWidth={2.6} /> : <span className="habit-min-label">mín</span>}
              </motion.span>
            )}
          </AnimatePresence>
          {burstKey > 0 && <Burst key={burstKey} />}
        </span>
      </div>
      {isTracked(habit) && <DetailStrip habit={habit} log={log} suggestion={suggestion} onOpen={onDetail} />}
    </motion.li>
  );
}

interface StripProps {
  habit: Habit;
  log?: HabitLog;
  suggestion?: string;
  onOpen: () => void;
}

/** Debajo del hábito: lo que anotaste, o la invitación a anotarlo. */
function DetailStrip({ habit, log, suggestion, onOpen }: StripProps) {
  const timer = useWorkoutTimer(habit.id);
  let text: string;
  if (timer.running) text = `Entrenando · ${clock(timer.seconds)}`;
  else if (isWorkout(habit)) {
    const w = log?.workout;
    if (w) {
      text = [
        routineLabel(w.routine),
        w.minutes && `${w.minutes} min`,
        w.exercises.length && withUnit(w.exercises.length, 'ejercicios'),
      ]
        .filter(Boolean)
        .join(' · ');
    } else if (log) text = 'Anotar qué entrenaste';
    else text = `Toca ${suggestion ? routineLabel(suggestion).toLowerCase() : 'entrenar'}`;
  } else {
    const n = log ? amountOf(habit, log) : null;
    if (log?.note) text = `“${log.note}”`;
    else if (n !== null) text = `${formatQty(n)} de ${withUnit(habit.target!.value, habit.target!.unit)} · cambiar`;
    else text = 'Anotar cuánto hiciste';
  }
  return (
    <button type="button" className="habit-detail" onClick={onOpen} aria-label={`${habit.name}: ${text}`}>
      {timer.running ? <Timer size={14} aria-hidden /> : <PenLine size={14} aria-hidden />}
      <span>{text}</span>
    </button>
  );
}
