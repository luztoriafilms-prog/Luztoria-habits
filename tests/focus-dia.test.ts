import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { saveLog } from '../src/db/actions';
import { clearPending, pendingMinutes, recordFocus } from '../src/db/focusActions';
import { db } from '../src/db/schema';
import type { Habit, HabitLog } from '../src/db/types';
import { dayFocus, dayPlan } from '../src/domain/day';
import { byActivity, canFocus, IDLE, timeEntries } from '../src/domain/focus';

const HOY = '2026-12-16';
const base = { minimum: '', icon: 'x', color: '#fff', identity: '', category: 'mente', frequency: { kind: 'daily' }, order: 0, archived: 0, createdAt: '2026-12-01', updatedAt: 1 } as const;
const H = (p: Partial<Habit>) => ({ ...base, ...p }) as Habit;
const meditar = H({ id: 'm', name: 'Meditar', target: { value: 10, unit: 'minutos' }, time: '06:00' });
const estudiar = H({ id: 'e', name: 'Estudiar', tracking: 'study', target: { value: 30, unit: 'minutos' }, study: [{ name: 'DaVinci', topics: ['Práctica'] }] });
const leer = H({ id: 'l', name: 'Leer', tracking: 'reading', target: { value: 10, unit: 'páginas' }, time: '20:00' });
const entrenar = H({ id: 'g', name: 'Entrenar', tracking: 'workout', target: { value: 60, unit: 'minutos' }, time: '18:00' });
const pastillas = H({ id: 'p', name: 'Pastillas', tracking: 'checklist', items: [{ id: 'a', name: 'Zinc', time: '18:30' }, { id: 'b', name: 'C', time: '07:00' }, { id: 'c', name: 'Biotina', time: '07:00' }] });
const dormir = H({ id: 's', name: 'Dormir bien', tracking: 'sleep', sleep: { bed: '22:00', latest: '22:30', wake: '05:30', minHours: 7 } });
const all = [meditar, estudiar, leer, entrenar, pastillas, dormir];
const at = (h: number, m = 0, d = 16) => new Date(2026, 11, d, h, m);

const entries = async () => timeEntries(await db.habits.toArray(), await db.habitLogs.toArray(), await db.focusSessions.toArray(), await db.projects.toArray());

beforeEach(async () => {
  for (const t of [db.habits, db.habitLogs, db.focusSessions, db.projects, db.tombstones]) await t.clear();
  await db.habits.bulkPut(all);
});

describe('Focus suma en los hábitos', () => {
  it('meditar: acumula minutos y completa la meta', async () => {
    const s = { ...IDLE, habitId: 'm', startedAt: at(9).getTime() };
    await recordFocus(s, 6, 25, false);
    expect(await db.habitLogs.get(['m', HOY])).toMatchObject({ value: 6, level: 'minimum' });
    await recordFocus(s, 25, 25, true);
    expect(await db.habitLogs.get(['m', HOY])).toMatchObject({ value: 31, level: 'full' });
    expect(byActivity(await entries(), HOY, HOY)).toEqual([{ key: 'm', name: 'Meditar', color: '#fff', minutes: 31 }]);
  });
  it('estudio: queda con su tema, y a la 1 a. m. cuenta para el día vivido', async () => {
    await recordFocus({ ...IDLE, habitId: 'e', area: 'DaVinci', topic: 'Práctica', startedAt: at(1, 0, 17).getTime() }, 25, 25, true);
    expect((await db.habitLogs.get(['e', HOY]))!.study).toMatchObject([{ area: 'DaVinci', topic: 'Práctica', minutes: 25 }]);
  });
  it('lectura: el tiempo no se pierde ni se cuenta dos veces al anotar las páginas', async () => {
    await recordFocus({ ...IDLE, habitId: 'l', startedAt: at(20).getTime() }, 25, 25, true);
    expect(await db.habitLogs.count()).toBe(0);
    expect(await pendingMinutes('l', HOY)).toBe(25);
    expect(byActivity(await entries(), HOY, HOY)[0].minutes).toBe(25);
    await saveLog({ habitId: 'l', date: HOY, level: 'full', reading: [{ id: '1', bookId: 'b', title: 'x', from: 1, to: 12, minutes: 25 }] });
    await clearPending('l', HOY);
    expect(await pendingMinutes('l', HOY)).toBe(0);
    expect(byActivity(await entries(), HOY, HOY)[0].minutes).toBe(25);
  });
  it('proyectos aparte, y el entreno no va en Focus pero sí en el resumen', async () => {
    await db.projects.add({ id: 'x', name: 'Documental', color: '#111', archived: 1, updatedAt: 1 });
    await recordFocus({ ...IDLE, projectId: 'x', startedAt: at(9).getTime() }, 50, 50, true);
    await saveLog({ habitId: 'g', date: HOY, level: 'full', workout: { routine: 'pierna', muscles: [], exercises: [], minutes: 70 } });
    expect(byActivity(await entries(), HOY, HOY).map((x) => [x.name, x.minutes])).toEqual([['Entrenar', 70], ['Documental', 50]]);
    expect(all.filter(canFocus).map((h) => h.id)).toEqual(['m', 'e', 'l']);
  });
});

describe('Tu día', () => {
  const log = (habitId: string, more: Partial<HabitLog> = {}) => ({ habitId, date: HOY, level: 'full', updatedAt: 1, ...more }) as HabitLog;
  const plan = (now: Date, logs: HabitLog[] = [], running?: string, sleepStart: number | null = null) =>
    dayPlan({ habits: all, logs, now, running, sleepStart });
  const get = (p: ReturnType<typeof plan>, key: string) => p.find((i) => i.key === key)!;

  it('ordena por hora y dice lo que falta y lo que se pasó', () => {
    const p = plan(at(16), [log('m')]);
    expect(p.map((i) => i.name)).toEqual(['Levantarme', 'Meditar', 'Pastillas', 'Entrenar', 'Pastillas', 'Leer', 'Acostarme', 'Estudiar']);
    expect(get(p, 'm').state).toBe('done');
    expect(get(p, 'g')).toMatchObject({ state: 'next', left: 120 });
    expect(get(p, 'p|07:00')).toMatchObject({ state: 'late', left: -540, detail: 'C, Biotina' });
    expect(get(p, 'e').state).toBe('free');
    expect(dayFocus(p).map((i) => i.key)).toEqual(['s|wake', 'p|07:00', 'g']);
  });
  it('ahora, en curso y hecho', () => {
    expect(get(plan(at(18, 5)), 'g').state).toBe('now');
    expect(get(plan(at(18, 30), [], 'g'), 'g').state).toBe('running');
    expect(get(plan(at(18, 30), [log('g')], 'g'), 'g').state).toBe('done');
    expect(get(plan(at(19), [log('p', { level: 'minimum', checked: ['a'] })]), 'p|18:30').state).toBe('done');
  });
  it('pasada la medianoche sigue siendo el mismo día', () => {
    const p = plan(at(1, 0, 17));
    expect(get(p, 's|bed')).toMatchObject({ state: 'late', left: -180 });
    expect(get(plan(at(1, 0, 17), [], undefined, at(0, 50, 17).getTime()), 's|bed').state).toBe('done');
  });
});
