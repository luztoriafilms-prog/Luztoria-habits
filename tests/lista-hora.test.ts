import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setChecked, setItemTime } from '../src/db/actions';
import { db } from '../src/db/schema';
import type { Habit } from '../src/db/types';

const minox = {
  id: 'x', name: 'Minoxidil', minimum: '', icon: 'x', color: '#fff', identity: '', category: 'cuerpo', frequency: { kind: 'daily' }, order: 0, archived: 0,
  createdAt: '2026-12-01', updatedAt: 1, tracking: 'checklist', items: [{ id: 'am', name: 'En la mañana', time: '06:00' }, { id: 'pm', name: 'En la noche', time: '21:00' }],
} as unknown as Habit;
const HOY = '2026-12-18';
const get = () => db.habitLogs.get(['x', HOY]);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 18, 11, 30));
  for (const t of [db.habits, db.habitLogs, db.tombstones]) await t.clear();
  await db.habits.put(minox);
});
afterEach(() => vi.useRealTimers());

describe('Hora de cada cosa de la lista', () => {
  it('al marcarla hoy guarda la hora real, no la planeada', async () => {
    await setChecked(minox, HOY, ['am']);
    expect((await get())?.checkedAt).toEqual({ am: '11:30' });
  });

  it('se puede cambiar la hora después, y marcar otra con su hora', async () => {
    await setChecked(minox, HOY, ['am']);
    await setItemTime(minox, HOY, 'am', '09:45');
    await setItemTime(minox, HOY, 'pm', '10:15');
    const log = await get();
    expect(log?.checked).toEqual(['am', 'pm']);
    expect(log?.checkedAt).toEqual({ am: '09:45', pm: '10:15' });
    expect(log?.level).toBe('full');
  });

  it('desmarcar una cosa le quita la hora; marcar un día viejo no inventa hora', async () => {
    await setChecked(minox, HOY, ['am', 'pm']);
    await setChecked(minox, HOY, ['pm']);
    expect((await get())?.checkedAt).toEqual({ pm: '11:30' });
    await setChecked(minox, '2026-12-10', ['am']);
    expect((await db.habitLogs.get(['x', '2026-12-10']))?.checkedAt).toBeUndefined();
  });
});
