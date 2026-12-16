import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { saveLog, setChecked, setOutOfStock } from '../src/db/actions';
import { db } from '../src/db/schema';
import type { Habit } from '../src/db/types';
import { itemsOn, missingOn, setGap } from '../src/domain/gaps';
import { dayStatus, habitRate, indexLogs } from '../src/domain/stats';
import { bedtimeFor } from '../src/domain/tracking';

const HOY = '2026-12-16';
vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 16, 15) });
const pills: Habit = {
  id: 'p', name: 'Pastillas', minimum: '', icon: 'pill', color: '#fff', category: 'cuerpo', frequency: { kind: 'daily' },
  tracking: 'checklist', items: [{ id: 'a', name: 'Magnesio' }, { id: 'b', name: 'Zinc' }], order: 0, archived: 0, createdAt: '2026-12-10', updatedAt: 1,
} as Habit;
const get = async () => (await db.habits.get('p'))!;
const status = async (d: string) => dayStatus(indexLogs(await db.habitLogs.toArray()), await get(), d, HOY);

beforeEach(async () => {
  await db.habitLogs.clear();
  await db.habits.clear();
  await db.habits.put(pills);
});

describe('no tengo', () => {
  it('tomar todo lo que sí había es un día completo, y mañana sigue faltando', async () => {
    await setChecked(await get(), HOY, ['a']);
    expect(await status(HOY)).toBe('minimum');
    await setOutOfStock('p', 'b', HOY, true);
    expect(await status(HOY)).toBe('full');
    expect(itemsOn(await get(), '2026-12-20').map((i) => i.id)).toEqual(['a']);
    expect(itemsOn(await get(), '2026-12-15')).toHaveLength(2);
  });
  it('si no había ninguna, el día no cuenta ni a favor ni en contra', async () => {
    for (const id of ['a', 'b']) await setOutOfStock('p', id, '2026-12-15', true);
    expect(missingOn(await get(), '2026-12-15')).toBe('all');
    expect(await status('2026-12-15')).toBeNull();
    expect(await status('2026-12-14')).toBe('miss');
    expect(habitRate(await get(), new Map(), '2026-12-15', HOY, HOY).scheduled).toBe(0);
  });
  it('al volver a tener, los días que faltó se conservan', async () => {
    await setOutOfStock('p', 'b', '2026-12-15', true);
    await setChecked(await get(), HOY, ['a']);
    await setOutOfStock('p', 'b', HOY, false);
    expect((await get()).items![1].gaps).toEqual([{ from: '2026-12-15', to: '2026-12-15' }]);
    expect(await status(HOY)).toBe('minimum');
    await setOutOfStock('p', 'a', HOY, true);
    await setOutOfStock('p', 'a', HOY, false);
    expect((await get()).items![0].gaps).toBeUndefined();
  });
  it('un día viejo se corrige solo', async () => {
    await setOutOfStock('p', 'b', '2026-12-12', true);
    expect((await get()).items![1].gaps).toEqual([{ from: '2026-12-12', to: '2026-12-12' }]);
    expect(setGap([{ from: '2026-12-01' }], '2026-12-05', false, false)).toEqual([{ from: '2026-12-01', to: '2026-12-04' }, { from: '2026-12-06' }]);
  });
});

describe('cada noche por aparte', () => {
  it('la de anoche es de hoy y la de esta noche es de mañana', async () => {
    const anoche = new Date(2026, 11, 16, 1, 14).getTime();
    const estaNoche = new Date(2026, 11, 16, 22, 40).getTime();
    expect(bedtimeFor(HOY, anoche)).toBe('01:14');
    expect(bedtimeFor('2026-12-17', anoche)).toBeNull();
    expect(bedtimeFor(HOY, estaNoche)).toBeNull();
    expect(bedtimeFor('2026-12-17', estaNoche)).toBe('22:40');
    await saveLog({ habitId: 's', date: HOY, level: 'minimum', sleep: { bed: '01:14', wake: '08:16' } });
    await saveLog({ habitId: 's', date: '2026-12-17', level: 'full', sleep: { bed: '22:40', wake: '05:40' } });
    expect(await db.habitLogs.where('habitId').equals('s').count()).toBe(2);
  });
});
