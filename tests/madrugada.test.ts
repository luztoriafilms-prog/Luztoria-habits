import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveLog, setChecked, setDoneAt, toggleLog } from '../src/db/actions';
import { db } from '../src/db/schema';
import type { Habit } from '../src/db/types';
import { isLateNight, lateNights } from '../src/domain/lateNight';

const base = { minimum: '', icon: 'x', color: '#fff', identity: '', category: 'mente', frequency: { kind: 'daily' }, order: 0, archived: 0, createdAt: '2026-12-01', updatedAt: 1 } as const;
const H = (p: Partial<Habit>) => ({ ...base, ...p }) as Habit;
const meditar = H({ id: 'm', name: 'Meditar' });
const leer = H({ id: 'l', name: 'Leer', target: { value: 10, unit: 'páginas' } });
const pastillas = H({ id: 'p', name: 'Pastillas', tracking: 'checklist', items: [{ id: 'a', name: 'Zinc' }] });
const dormir = H({ id: 's', name: 'Dormir', tracking: 'sleep', sleep: { bed: '22:00', latest: '22:30', wake: '05:30', minHours: 7 } });
const JUEVES = '2026-12-17';
const VIERNES = '2026-12-18';
const at = (d: number, h: number, m = 0) => vi.setSystemTime(new Date(2026, 11, d, h, m));
const get = (id: string, date: string) => db.habitLogs.get([id, date]);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  for (const t of [db.habits, db.habitLogs, db.tombstones]) await t.clear();
  await db.habits.bulkPut([meditar, leer, pastillas, dormir]);
});
afterEach(() => vi.useRealTimers());

describe('Hora en que lo hiciste', () => {
  it('a la 1:20 a. m. del viernes cuenta para el jueves y queda de madrugada', async () => {
    at(18, 1, 20);
    await toggleLog('m', JUEVES, 'full');
    const log = await get('m', JUEVES);
    expect(log?.doneAt).toBe('01:20');
    expect(isLateNight(log, meditar)).toBe(true);
  });

  it('en el mismo día guarda la hora, pero no es madrugada', async () => {
    at(17, 21, 5);
    await toggleLog('m', JUEVES, 'full');
    const log = await get('m', JUEVES);
    expect(log?.doneAt).toBe('21:05');
    expect(isLateNight(log, meditar)).toBe(false);
  });

  it('cambiar lo anotado después no le cambia la hora', async () => {
    at(18, 0, 40);
    await saveLog({ habitId: 'l', date: JUEVES, level: 'minimum', value: 4 });
    at(18, 2, 10);
    await saveLog({ habitId: 'l', date: JUEVES, level: 'full', value: 12 });
    expect((await get('l', JUEVES))?.doneAt).toBe('00:40');
  });

  it('marcado desde «Ayer» a media mañana no inventa hora; la ponés vos', async () => {
    at(18, 10, 0);
    await toggleLog('m', JUEVES, 'full');
    expect((await get('m', JUEVES))?.doneAt).toBeUndefined();
    await setDoneAt('m', JUEVES, '01:30');
    expect(isLateNight(await get('m', JUEVES), meditar)).toBe(true);
    await setDoneAt('m', JUEVES);
    expect((await get('m', JUEVES))?.doneAt).toBeUndefined();
  });

  it('la hora elegida antes de guardar se usa al guardar', async () => {
    at(18, 10, 0);
    await setDoneAt('l', JUEVES, '02:15');
    await saveLog({ habitId: 'l', date: JUEVES, level: 'full', value: 10 });
    expect((await get('l', JUEVES))?.doneAt).toBe('02:15');
  });

  it('pasadas las 3 a. m. ya es viernes', async () => {
    at(18, 3, 5);
    await toggleLog('m', VIERNES, 'full');
    const log = await get('m', VIERNES);
    expect(log?.doneAt).toBe('03:05');
    expect(isLateNight(log, meditar)).toBe(false);
  });

  it('las listas conservan la hora entre una marca y otra', async () => {
    at(18, 1, 0);
    await setChecked(pastillas, JUEVES, ['a']);
    at(18, 1, 30);
    await setChecked(pastillas, JUEVES, ['a']);
    expect((await get('p', JUEVES))?.doneAt).toBe('01:00');
  });
});

describe('Progreso: de madrugada', () => {
  it('cuenta noches y hábitos; el sueño y los fallos no cuentan', async () => {
    const L = (habitId: string, date: string, doneAt: string, level: 'full' | 'fail' = 'full') => ({ habitId, date, level, doneAt, updatedAt: 1 });
    const logs = [
      L('m', '2026-12-14', '01:10'),
      L('l', '2026-12-14', '00:20'),
      L('l', '2026-12-16', '02:50'),
      L('l', '2026-12-15', '22:00'),
      L('s', '2026-12-16', '01:00'),
      L('m', '2026-12-17', '01:00', 'fail'),
      L('m', '2026-12-01', '01:00'),
    ];
    const r = lateNights([meditar, leer, dormir], logs, '2026-12-14', '2026-12-20');
    expect(r.nights).toBe(2);
    expect(r.total).toBe(3);
    expect(r.byHabit.map((x) => [x.habit.name, x.count, x.last])).toEqual([
      ['Leer', 2, '2026-12-16'],
      ['Meditar', 1, '2026-12-14'],
    ]);
  });
});
