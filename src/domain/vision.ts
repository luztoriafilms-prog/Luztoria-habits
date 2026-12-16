import type { Affirmation, Goal, Habit, HabitLog, ISODate } from '../db/types';

/** Avance de una meta de 0 a 1. */
export function goalProgress(goal: Goal, logs: HabitLog[]): { value: number; current: number; target: number } {
  if (goal.done) return { value: 1, current: 1, target: 1 };
  const m = goal.measure;
  if (m.kind === 'check') return { value: 0, current: 0, target: 1 };
  if (m.kind === 'number') {
    const value = m.target > 0 ? Math.min(1, Math.max(0, m.current / m.target)) : 0;
    return { value, current: m.current, target: m.target };
  }
  const prefix = `${goal.year}-`;
  const current = logs.filter((l) => l.habitId === m.habitId && l.level !== 'fail' && l.date.startsWith(prefix)).length;
  return { value: m.target > 0 ? Math.min(1, current / m.target) : 0, current, target: m.target };
}

/** ¿Cuánto del año ya pasó? Sirve para comparar "vas al 40 % y el año al 95 %". */
export function yearElapsed(year: number, today: ISODate): number {
  const y = Number(today.slice(0, 4));
  if (y < year) return 0;
  if (y > year) return 1;
  const start = new Date(year, 0, 1).getTime();
  const end = new Date(year + 1, 0, 1).getTime();
  const [, m, d] = today.split('-').map(Number);
  return (new Date(year, m - 1, d, 12).getTime() - start) / (end - start);
}

/** Número de día desde una fecha fija: cambia una vez por día. */
function dayNumber(date: ISODate): number {
  const [y, m, d] = date.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

/** Elemento del día: rota en orden, uno distinto cada día. */
export function pickOfDay<T>(items: T[], date: ISODate): T | undefined {
  if (items.length === 0) return undefined;
  return items[dayNumber(date) % items.length];
}

export function activeAffirmations(list: Affirmation[]): Affirmation[] {
  return list.filter((a) => !a.archived).sort((a, b) => a.order - b.order);
}

/** "Soy *constante* y *creativo*" → partes con marca de palabra clave. */
export function parseKeywords(text: string): { text: string; key: boolean }[] {
  const out: { text: string; key: boolean }[] = [];
  const re = /\*([^*]+)\*/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), key: false });
    out.push({ text: m[1], key: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), key: false });
  return out;
}

export function habitName(habits: Habit[], id: string): string {
  return habits.find((h) => h.id === id)?.name ?? 'hábito borrado';
}

/**
 * Año que conviene mostrar: en diciembre ya se planea el siguiente, así que
 * se ofrece el año que viene.
 */
export function planningYear(today: ISODate): number {
  const y = Number(today.slice(0, 4));
  return today.slice(5, 7) === '12' ? y + 1 : y;
}
