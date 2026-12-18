import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, CircleSlash, Clock, Link2, Moon, PackageX, PenLine, Timer, X } from 'lucide-react';
import { isLateNight } from '../../domain/lateNight';
import { useState } from 'react';
import type { Habit, HabitLog, ISODate, LogLevel } from '../../db/types';
import { Icon } from '../../components/ui/Icon';
import { Burst } from '../../components/motion/Burst';
import { useLongPress } from '../../hooks/useLongPress';
import { livedDay } from '../../domain/dates';
import { isOut, itemsOn, missingOn } from '../../domain/gaps';
import { paceOf } from '../../domain/reading';
import {
  amountOf,
  checkedOf,
  formatHours,
  formatQty,
  formatTime,
  isTracked,
  routineLabel,
  sleepMinutes,
  trackingOf,
  unitOf,
  withUnit,
} from '../../domain/tracking';
import { clock, useWorkoutTimer } from '../log/useWorkoutTimer';
import '../log/log.css';

interface Props {
  habit: Habit;
  log: HabitLog | undefined;
  date: ISODate;
  /** Rutina que toca hoy (solo entrenos) */
  suggestion?: string;
  /** "2 de 5 esta semana" */
  week?: string;
  /** Hora actual 'HH:MM', para avisar lo atrasado de una lista */
  clockNow: string;
  onDetail: () => void;
  /** Día ya cerrado: ofrecer poner a qué hora lo hiciste */
  askTime?: boolean;
  onCheck: (ids: string[]) => void;
  onTap: () => Promise<LogLevel | null>;
  onLongPress: () => Promise<LogLevel | null>;
}

const HOLD_MS = 500;

export function HabitRow({ habit, log, date, suggestion, week, clockNow, onDetail, askTime, onCheck, onTap, onLongPress }: Props) {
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
  const failed = level === 'fail';
  const noStock = missingOn(habit, date);
  const there = itemsOn(habit, date).length;
  const kind = trackingOf(habit);
  const amount = log ? amountOf(habit, log) : null;
  const subtitle =
    week && !level
      ? week
      : kind === 'checklist'
    ? noStock === 'all'
        ? 'No tenés · no cuenta en contra'
        : `${checkedOf(habit, log).length} de ${there}` + (noStock ? ` · ${(habit.items?.length ?? 0) - there} que no tenés` : '')
    : kind === 'sleep'
      ? log?.sleep
        ? formatHours(sleepMinutes(log.sleep))
        : `De ${formatTime(habit.sleep!.bed)} a ${formatTime(habit.sleep!.wake)}`
      : minimum
    ? `Versión mínima · ${amount !== null ? withUnit(amount, unitOf(habit)) : log?.workout ? 'lo que pudiste' : habit.minimum}`
    : habit.target
      ? withUnit(amount ?? habit.target.value, unitOf(habit))
      : habit.minimum
        ? `Mínimo: ${habit.minimum}`
        : '';

  return (
    <motion.li
      layout="position"
      className={'habit-row' + (done ? ' is-done' : '') + (minimum ? ' is-minimum' : '') + (failed ? ' is-fail' : '') + (noStock === 'all' ? ' is-out' : '')}
      style={{ '--habit': habit.color } as React.CSSProperties}
    >
      <div
        role="checkbox"
        tabIndex={0}
        aria-checked={done ? 'true' : minimum ? 'mixed' : 'false'}
        aria-label={`${habit.name}. ${done ? 'Completo' : minimum ? 'Versión mínima' : failed ? 'No alcanzó' : noStock === 'all' ? 'No tenés' : 'Pendiente'}. Enter para completar, M para versión mínima.`}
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
          {isLateNight(log, habit) && (
            <span className="habit-after habit-late">
              <Moon size={12} aria-hidden /> De madrugada · {formatTime(log!.doneAt!)}
            </span>
          )}
          {habit.time && !level && (
            <span className="habit-after">
              <Clock size={12} aria-hidden /> {formatTime(habit.time)}
            </span>
          )}
          {habit.after && !level && (
            <span className="habit-after">
              <Link2 size={12} aria-hidden /> {habit.after}
            </span>
          )}
        </span>

        <span className="habit-check" aria-hidden>
          {noStock === 'all' && <CircleSlash size={18} />}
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
                {done ? <Check size={18} strokeWidth={2.6} /> : failed ? <X size={17} strokeWidth={2.6} /> : <span className="habit-min-label">mín</span>}
              </motion.span>
            )}
          </AnimatePresence>
          {burstKey > 0 && <Burst key={burstKey} />}
        </span>
      </div>
      {kind === 'checklist' && <CheckStrip habit={habit} log={log} date={date} clockNow={clockNow} onCheck={onCheck} onOpen={onDetail} />}
      {isTracked(habit) && kind !== 'checklist' && <DetailStrip habit={habit} log={log} suggestion={suggestion} onOpen={onDetail} />}
      {askTime && log && log.level !== 'fail' && !isTracked(habit) && kind !== 'checklist' && (
        <button type="button" className="habit-detail" onClick={onDetail}>
          <Clock size={14} aria-hidden />
          <span>{log.doneAt ? (isLateNight(log, habit) ? "Cambiar la hora" : `Lo hiciste a las ${formatTime(log.doneAt)} · cambiar`) : '¿A qué hora lo hiciste?'}</span>
        </button>
      )}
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
  const kind = trackingOf(habit);
  if (timer.running) text = `${kind === 'study' ? 'Estudiando' : kind === 'reading' ? 'Leyendo' : kind === 'workout' ? 'Entrenando' : 'En curso'} · ${clock(timer.seconds)}`;
  else if (kind === 'study') {
    const s = log?.study;
    text = s?.length
      ? `${withUnit(amountOf(habit, log!)!, 'minutos')} · ${[...new Set(s.map((x) => x.topic))].join(', ')} · sumar`
      : 'Anotar qué estudiaste';
  } else if (kind === 'reading') {
    const p = log?.reading && paceOf(log.reading);
    text = p ? [withUnit(p.pages, 'páginas'), p.minutes && `${p.minutes} min`, 'sumar'].filter(Boolean).join(' · ') : (suggestion ?? 'Anotar qué leíste');
  } else if (kind === 'sleep') {
    text = log?.sleep
      ? `${log.date === livedDay() ? 'Anoche: ' : ''}${formatTime(log.sleep.bed)} a ${formatTime(log.sleep.wake)} · cambiar`
      : '¿A qué hora te acostaste y te levantaste?';
  } else if (kind === 'workout') {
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

/** Lista del día con su hora: cada cosa se marca con un toque. Lo atrasado sale resaltado. */
function CheckStrip({ habit, log, date, clockNow, onCheck, onOpen }: { habit: Habit; log?: HabitLog; date: ISODate; clockNow: string; onCheck: (ids: string[]) => void; onOpen: () => void }) {
  const checked = checkedOf(habit, log);
  return (
    <div className="check-strip" role="group" aria-label={habit.name}>
      {(habit.items ?? []).map((i) => {
        if (isOut(i, date))
          return (
            <button type="button" key={i.id} className="is-out" aria-label={`${i.name}: no tengo. Abrir para cambiarlo`} onClick={onOpen}>
              {i.name}
              <small>no tengo</small>
            </button>
          );
        const on = checked.includes(i.id);
        const late = !on && !!i.time && i.time <= clockNow;
        return (
          <button
            type="button"
            key={i.id}
            role="checkbox"
            aria-checked={on}
            className={(on ? 'is-on' : '') + (late ? ' is-late' : '')}
            title={i.hint}
            onClick={() => onCheck(on ? checked.filter((x) => x !== i.id) : [...checked, i.id])}
          >
            {on && <Check size={13} strokeWidth={2.8} aria-hidden />}
            {i.name}
            {on && log?.checkedAt?.[i.id] ? <small>{formatTime(log.checkedAt[i.id])}</small> : i.time && <small>{formatTime(i.time)}</small>}
          </button>
        );
      })}
      {checked.length > 0 && (
        <button type="button" className="strip-more" onClick={onOpen}>
          <Clock size={14} aria-hidden /> Cambiar la hora
        </button>
      )}
      <button type="button" className="strip-more" onClick={onOpen}>
        <PackageX size={14} aria-hidden /> {missingOn(habit, date) === 'all' ? 'Ya tengo' : '¿No tenés alguna?'}
      </button>
    </div>
  );
}
