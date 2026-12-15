import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, Link2 } from 'lucide-react';
import { useState } from 'react';
import type { Habit, LogLevel } from '../../db/types';
import { Icon } from '../../components/ui/Icon';
import { Burst } from '../../components/motion/Burst';
import { useLongPress } from '../../hooks/useLongPress';
import { formatInt } from '../../domain/format';

interface Props {
  habit: Habit;
  level: LogLevel | undefined;
  onTap: () => Promise<LogLevel | null>;
  onLongPress: () => Promise<LogLevel | null>;
}

const HOLD_MS = 500;

export function HabitRow({ habit, level, onTap, onLongPress }: Props) {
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
  const subtitle = minimum
    ? `Versión mínima · ${habit.minimum}`
    : habit.target
      ? `${formatInt(habit.target.value)} ${habit.target.unit}`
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
    </motion.li>
  );
}
