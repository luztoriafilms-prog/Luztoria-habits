import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { db } from '../../db/schema';
import { setSetting } from '../../db/actions';
import { recordFocus } from '../../db/focusActions';
import type { Habit } from '../../db/types';
import {
  DEFAULT_POMODORO,
  IDLE,
  nextPhase,
  phaseMs,
  remainingMs,
  targetOf,
  type FocusTarget,
  type PomodoroConfig,
  type TimerState,
} from '../../domain/focus';
import { useSetting } from '../../hooks/useSettings';
import { vibrate } from '../../hooks/haptics';

/** Campanita suave hecha con el sintetizador del navegador (sin archivos externos). */
export function chime() {
  try {
    const ctx = new AudioContext();
    [660, 880].forEach((freq, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      const t = ctx.currentTime + i * 0.28;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 1.3);
    });
    window.setTimeout(() => void ctx.close(), 2000);
  } catch {
    /* sin audio, no pasa nada */
  }
}

type Timer = ReturnType<typeof useTimerState>;
const Ctx = createContext<Timer | null>(null);

/** Vive en toda la app: el pomodoro termina y se anota aunque estés en otra sección. */
export function TimerProvider({ children }: { children: ReactNode }) {
  return <Ctx.Provider value={useTimerState()}>{children}</Ctx.Provider>;
}
export const useTimer = () => useContext(Ctx)!;

function useTimerState() {
  const cfg = useSetting<PomodoroConfig>('pomodoro', DEFAULT_POMODORO);
  const [state, setState] = useState<TimerState | null>(null);
  const [now, setNow] = useState(Date.now());
  const completing = useRef(false);
  /** Lo último que se anotó, para confirmarlo en pantalla */
  const [added, setAdded] = useState<{ habit: Habit | null; minutes: number } | null>(null);
  const record = useCallback(async (s: TimerState, minutes: number, planned: number, completed: boolean) => {
    if (minutes < 1) return;
    const habit = await recordFocus(s, minutes, planned, completed);
    setAdded({ habit, minutes });
  }, []);

  // Cargar el estado guardado (puede venir corriendo de antes).
  useEffect(() => {
    void db.settings.get('timer').then((row) => setState((row?.value as TimerState) ?? IDLE));
  }, []);

  const save = useCallback((s: TimerState) => {
    setState(s);
    void setSetting('timer', s);
  }, []);

  // Reloj
  useEffect(() => {
    if (!state?.running) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [state?.running]);

  const remaining = state ? remainingMs(state, cfg, now) : phaseMs('focus', cfg);
  const total = state ? phaseMs(state.phase, cfg) : phaseMs('focus', cfg);

  // Fase terminada
  useEffect(() => {
    if (!state?.running || remaining > 0 || completing.current) return;
    completing.current = true;
    const finish = async () => {
      if (state.phase === 'focus') await record(state, cfg.focus, cfg.focus, true);
      const next = nextPhase(state, cfg);
      save({ phase: next.phase, cycle: next.cycle, running: false, ...targetOf(state) });
      vibrate([200, 100, 200]);
      chime();
      completing.current = false;
    };
    void finish();
  }, [state, remaining, cfg, save, record]);

  // Título de la pestaña con la cuenta regresiva
  useEffect(() => {
    if (!state?.running) {
      document.title = 'Luztoria';
      return;
    }
    const m = Math.ceil(remaining / 60_000);
    document.title = `${m} min · ${state.phase === 'focus' ? 'Foco' : 'Descanso'}`;
  }, [state?.running, state?.phase, remaining]);
  useEffect(() => () => void (document.title = 'Luztoria'), []);

  const start = () => {
    if (!state) return;
    const rem = state.remaining ?? phaseMs(state.phase, cfg);
    const t = Date.now();
    setAdded(null);
    save({
      ...state,
      running: true,
      endsAt: t + rem,
      remaining: undefined,
      startedAt: state.phase === 'focus' ? (state.startedAt ?? t) : undefined,
    });
    setNow(t);
  };

  const pause = () => {
    if (!state?.running) return;
    save({ ...state, running: false, remaining: remainingMs(state, cfg, Date.now()), endsAt: undefined });
  };

  /** Minutos completos que lleva el foco que se está haciendo. */
  const done = state?.phase === 'focus' && state.startedAt ? Math.floor((total - remaining) / 60_000) : 0;

  /** Terminar antes: se guardan los minutos ya hechos. */
  const reset = async () => {
    if (!state || completing.current) return;
    completing.current = true;
    await record(state, done, cfg.focus, false);
    save({ phase: 'focus', cycle: state.cycle, running: false, ...targetOf(state) });
    completing.current = false;
  };

  /** Saltar a la siguiente fase, guardando lo que se llevaba. */
  const skip = async () => {
    if (!state || completing.current) return;
    completing.current = true;
    await record(state, done, cfg.focus, false);
    const next = nextPhase(state, cfg);
    save({ phase: next.phase, cycle: next.cycle, running: false, ...targetOf(state) });
    completing.current = false;
  };

  const setTarget = (t: FocusTarget) => {
    if (!state) return;
    setAdded(null);
    save({ ...state, projectId: undefined, habitId: undefined, area: undefined, topic: undefined, ...t });
  };

  return { cfg, state, remaining, total, done, added, start, pause, reset, skip, setTarget };
}
