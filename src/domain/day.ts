import type { Habit, HabitLog, ISODate } from '../db/types';
import { addDays, DAY_CLOSES, livedDay, today } from './dates';
import { itemsOn, missingOn } from './gaps';
import { habitsForDay } from './schedule';
import { doneInWeek, indexLogs } from './stats';
import { bedtimeFor, checkedOf, trackingOf } from './tracking';

export type DayState = 'done' | 'running' | 'late' | 'now' | 'next' | 'free';

export interface DayItem {
  key: string;
  habitId: string;
  name: string;
  /** Qué cosas de la lista tocan a esa hora */
  detail?: string;
  /** 'HH:MM', o nada si no tiene hora */
  time?: string;
  state: DayState;
  /** Minutos que faltan; negativo si ya se pasó */
  left: number;
}

/** Minutos desde la medianoche del día vivido: la 1 a. m. va al final de la noche. */
function minutesOf(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return (h < DAY_CLOSES ? h + 24 : h) * 60 + m;
}

/** Los primeros minutos todavía es «ahora», no atraso. */
const GRACE = 10;

interface Input {
  habits: Habit[];
  /** Registros de la semana */
  logs: HabitLog[];
  now: Date;
  /** Hora en que tocó «Me acuesto» */
  sleepStart: number | null;
  /** Hábito con el cronómetro o el Focus andando */
  running?: string;
}

/** El día en orden: lo hecho, lo atrasado y lo que sigue, según la hora de cada hábito. */
export function dayPlan({ habits, logs, now, sleepStart, running }: Input): DayItem[] {
  const date: ISODate = livedDay(now);
  const nowMin = now.getHours() * 60 + now.getMinutes() + (date === today(now) ? 0 : 1440);
  const idx = indexLogs(logs);
  const items: DayItem[] = [];

  const add = (h: Habit, part: { key?: string; name?: string; detail?: string; time?: string; done: boolean }) => {
    const left = part.time ? minutesOf(part.time) - nowMin : 0;
    const state: DayState = part.done
      ? 'done'
      : running === h.id
        ? 'running'
        : !part.time
          ? 'free'
          : left > 0
            ? 'next'
            : left > -GRACE
              ? 'now'
              : 'late';
    items.push({ key: h.id + (part.key ?? ''), habitId: h.id, name: part.name ?? h.name, detail: part.detail, time: part.time, state, left });
  };

  for (const h of habitsForDay(habits, date)) {
    if (missingOn(h, date) === 'all') continue;
    const log = logs.find((l) => l.habitId === h.id && l.date === date);
    const kind = trackingOf(h);
    if (kind === 'sleep' && h.sleep) {
      add(h, { key: '|wake', name: 'Levantarme', time: h.sleep.wake, done: !!log?.sleep });
      add(h, { key: '|bed', name: 'Acostarme', time: h.sleep.bed, done: bedtimeFor(addDays(date, 1), sleepStart) !== null });
      continue;
    }
    if (kind === 'checklist') {
      const there = itemsOn(h, date);
      const checked = checkedOf(h, log);
      for (const time of new Set(there.map((i) => i.time ?? h.time))) {
        const group = there.filter((i) => (i.time ?? h.time) === time);
        add(h, { key: '|' + (time ?? ''), detail: group.map((i) => i.name).join(', '), time, done: group.every((i) => checked.includes(i.id)) });
      }
      continue;
    }
    // Los de «veces por semana» salen solo si tienen hora y todavía falta alguna vez.
    if (h.frequency.kind === 'weekly' && !log && (!h.time || doneInWeek(h, idx, date) >= h.frequency.times)) continue;
    add(h, { time: h.time, done: !!log && log.level !== 'fail' });
  }
  return items.sort((a, b) => (a.time ? minutesOf(a.time) : 9999) - (b.time ? minutesOf(b.time) : 9999));
}

/** Lo que importa ahora: lo que está en curso, lo último que se atrasó y lo que sigue. */
export function dayFocus(items: DayItem[]): DayItem[] {
  const late = items.filter((i) => i.state === 'late').slice(-2);
  const now = items.filter((i) => i.state === 'running' || i.state === 'now');
  const next = items.find((i) => i.state === 'next');
  return items.filter((i) => late.includes(i) || now.includes(i) || i === next);
}
