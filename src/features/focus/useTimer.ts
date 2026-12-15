import { useCallback, useEffect, useRef, useState } from 'react';
import { db } from '../../db/schema';
import { setSetting } from '../../db/actions';
import { toISODate } from '../../domain/dates';
import {
  DEFAULT_POMODORO,
  IDLE,
  nextPhase,
  phaseMs,
  remainingMs,
  type PomodoroConfig,
  type TimerState,
} from '../../domain/focus';
import { useSetting } from '../../hooks/useSettings';
import { vibrate } from '../../hooks/haptics';

/** Campanita suave hecha con el sintetizador del navegador (sin archivos externos). */
function chime() {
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

async function recordSession(state: TimerState, minutes: number, planned: number, completed: boolean) {
  if (minutes < 1) return;
  const startedAt = state.startedAt ?? Date.now() - minutes * 60_000;
  await db.focusSessions.add({
    id: crypto.randomUUID(),
    date: toISODate(new Date(startedAt)),
    startedAt,
    minutes,
    planned,
    projectId: state.projectId,
    completed,
    updatedAt: Date.now(),
  });
}

export function useTimer() {
  const cfg = useSetting<PomodoroConfig>('pomodoro', DEFAULT_POMODORO);
  const [state, setState] = useState<TimerState | null>(null);
  const [now, setNow] = useState(Date.now());
  const completing = useRef(false);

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
      if (state.phase === 'focus') await recordSession(state, cfg.focus, cfg.focus, true);
      const next = nextPhase(state, cfg);
      save({ phase: next.phase, cycle: next.cycle, running: false, projectId: state.projectId });
      vibrate([200, 100, 200]);
      chime();
      completing.current = false;
    };
    void finish();
  }, [state, remaining, cfg, save]);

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

  /** Reiniciar: si se cortó un foco, se guardan los minutos ya hechos. */
  const reset = async () => {
    if (!state) return;
    if (state.phase === 'focus' && state.startedAt) {
      const done = Math.floor((phaseMs('focus', cfg) - remainingMs(state, cfg, Date.now())) / 60_000);
      await recordSession(state, done, cfg.focus, false);
    }
    save({ phase: 'focus', cycle: state.cycle, running: false, projectId: state.projectId });
  };

  /** Saltar a la siguiente fase sin registrar. */
  const skip = () => {
    if (!state) return;
    const next = nextPhase(state, cfg);
    save({ phase: next.phase, cycle: next.cycle, running: false, projectId: state.projectId });
  };

  const setProject = (projectId?: string) => state && save({ ...state, projectId });

  return { cfg, state, remaining, total, start, pause, reset, skip, setProject };
}
