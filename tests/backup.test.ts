import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { planMerge } from '../src/domain/backup';
import { db, TABLES } from '../src/db/schema';
import { buildBackup, mergeBackup, replaceWithBackup } from '../src/db/backup';
import { toggleLog } from '../src/db/actions';
import { ensureSeeded } from '../src/db/seed';

const T = ['habits', 'habitLogs', 'tombstones'] as const;

describe('planMerge', () => {
  it('gana la versión más reciente de cada registro', () => {
    const plan = planMerge(
      { habits: [{ id: 'a', name: 'viejo', updatedAt: 1 }, { id: 'b', name: 'mío', updatedAt: 9 }] },
      { habits: [{ id: 'a', name: 'nuevo', updatedAt: 5 }, { id: 'b', name: 'suyo', updatedAt: 3 }, { id: 'c', updatedAt: 1 }] },
      T,
    );
    expect(plan.put.habits.map((r) => r.id)).toEqual(['a', 'c']);
    expect(plan.stats).toEqual({ added: 1, updated: 1, removed: 0 });
  });

  it('lo borrado en el otro dispositivo se borra aquí y no revive', () => {
    const tomb = { id: 'habitLogs|h|2026-12-10', table: 'habitLogs', key: 'h|2026-12-10', deletedAt: 10 };
    const plan = planMerge(
      { habitLogs: [{ habitId: 'h', date: '2026-12-10', updatedAt: 5 }] },
      { habitLogs: [], tombstones: [tomb] },
      T,
    );
    expect(plan.remove.habitLogs).toEqual(['h|2026-12-10']);
    // y al revés: lo que borré aquí no vuelve desde el respaldo viejo
    const back = planMerge({ habitLogs: [], tombstones: [tomb] }, { habitLogs: [{ habitId: 'h', date: '2026-12-10', updatedAt: 5 }] }, T);
    expect(back.put.habitLogs).toBeUndefined();
  });

  it('si lo volviste a marcar después de borrarlo, gana la marca', () => {
    const tomb = { id: 'habitLogs|h|d', table: 'habitLogs', key: 'h|d', deletedAt: 10 };
    const plan = planMerge({ habitLogs: [], tombstones: [tomb] }, { habitLogs: [{ habitId: 'h', date: 'd', updatedAt: 20 }] }, T);
    expect(plan.put.habitLogs).toHaveLength(1);
  });

  it('no copia ajustes propios de cada dispositivo', () => {
    const plan = planMerge({ settings: [] }, { settings: [{ key: 'timer', updatedAt: 1 }, { key: 'fx', updatedAt: 1 }] }, ['settings']);
    expect(plan.put.settings.map((r) => r.key)).toEqual(['fx']);
  });
});

describe('respaldo en la base real', () => {
  beforeEach(async () => {
    await Promise.all(TABLES.map((t) => db.table(t).clear()));
    await ensureSeeded();
  });

  it('computadora → celular: fusiona sin duplicar los datos de ejemplo', async () => {
    // "Computadora": marca un hábito y renombra una categoría
    await toggleLog('ejemplo-leer', '2026-12-14', 'full');
    await db.financeCategories.update('cat-gasto-0', { name: 'Supermercado', updatedAt: Date.now() });
    const laptop = await buildBackup();

    // "Celular" recién instalado
    await Promise.all(TABLES.map((t) => db.table(t).clear()));
    await ensureSeeded();
    const before = await db.financeCategories.count();
    const stats = await mergeBackup(laptop);

    expect(await db.financeCategories.count()).toBe(before);
    expect((await db.financeCategories.get('cat-gasto-0'))?.name).toBe('Supermercado');
    expect(await db.habitLogs.get(['ejemplo-leer', '2026-12-14'])).toBeTruthy();
    expect(stats.added).toBe(1);

    // Desmarcar en el celular y fusionar de nuevo el respaldo viejo: no revive
    await toggleLog('ejemplo-leer', '2026-12-14', 'full');
    await mergeBackup(laptop);
    expect(await db.habitLogs.get(['ejemplo-leer', '2026-12-14'])).toBeUndefined();
  });

  it('reemplazar deja exactamente el respaldo', async () => {
    const snap = await buildBackup();
    await db.habits.clear();
    await replaceWithBackup(snap);
    expect(await db.habits.count()).toBe(5);
  });
});
