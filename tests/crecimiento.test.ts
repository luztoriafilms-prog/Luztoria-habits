import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Habit, HabitLog } from '../src/db/types';
import { db, TABLES } from '../src/db/schema';
import { buildBackup } from '../src/db/backup';
import { isBackupFile } from '../src/domain/backup';
import { addPack, PACK } from '../src/db/pack';
import { setChecked } from '../src/db/actions';
import { dayStatus, habitRate, indexLogs, periodOf, previousSlice, streakOf } from '../src/domain/stats';
import { amountOf, nightView, parseItems, sleepLevel, sleepMinutes, studyBreakdown, totals } from '../src/domain/tracking';

const base: Habit = {
  id: 'h', name: 'H', icon: 'smile', color: '', identity: '', frequency: { kind: 'weekly', times: 5 }, minimum: '', category: 'cuerpo',
  order: 0, archived: 0, createdAt: '2026-12-01', updatedAt: 0,
};
const log = (date: string, x: Partial<HabitLog> = {}): HabitLog => ({ habitId: 'h', date, level: 'full', updatedAt: 1, ...x });

describe('veces por semana', () => {
  const MON = '2026-12-07', SUN = '2026-12-13', LATER = '2026-12-20';
  it('con 5 de 5 la semana queda en 100 %, sin importar los días', () => {
    const idx = indexLogs(['07', '09', '10', '12', '13'].map((d) => log(`2026-12-${d}`)));
    expect(habitRate(base, idx, MON, SUN, LATER)).toMatchObject({ scheduled: 5, done: 5, rate: 1 });
  });
  it('faltar 2 veces son 2 fallos, y más de la meta no pasa de 100 %', () => {
    const three = indexLogs(['07', '08', '09'].map((d) => log(`2026-12-${d}`)));
    expect(habitRate(base, three, MON, SUN, LATER)).toMatchObject({ scheduled: 5, done: 3 });
    const seven = indexLogs(['07', '08', '09', '10', '11', '12', '13'].map((d) => log(`2026-12-${d}`)));
    expect(habitRate(base, seven, MON, SUN, LATER).rate).toBe(1);
  });
  it('no sale en rojo mientras quede margen', () => {
    const idx = indexLogs([]);
    expect(dayStatus(idx, base, '2026-12-07', '2026-12-09')).toBeNull();
    expect(dayStatus(idx, base, '2026-12-08', '2026-12-09')).toBeNull();
    expect(dayStatus(idx, base, '2026-12-09', '2026-12-10')).toBe('miss');
  });
  it('si el hábito nació a mitad de semana, pide solo lo que cabe', () => {
    const idx = indexLogs([]);
    expect(habitRate({ ...base, createdAt: '2026-12-11' }, idx, MON, SUN, LATER).scheduled).toBe(3);
  });
  it('el video semanal: un domingo sin hacerlo es un fallo', () => {
    const video = { ...base, frequency: { kind: 'weekly' as const, times: 1 } };
    expect(habitRate(video, indexLogs([]), MON, SUN, LATER).scheduled).toBe(1);
    expect(habitRate(video, indexLogs([log('2026-12-09')]), MON, SUN, LATER)).toMatchObject({ scheduled: 1, done: 1 });
  });
});

describe('sueño', () => {
  const plan = { bed: '22:00', latest: '22:30', wake: '05:30', minHours: 7 };
  it('verde, amarillo y rojo', () => {
    expect(sleepMinutes({ bed: '22:00', wake: '05:30' })).toBe(450);
    expect(sleepLevel(plan, { bed: '22:30', wake: '05:30' })).toBe('full');
    expect(sleepLevel(plan, { bed: '23:30', wake: '07:00' })).toBe('minimum');
    expect(sleepLevel(plan, { bed: '22:00', wake: '03:00' })).toBe('minimum');
    expect(sleepLevel(plan, { bed: '00:15', wake: '05:30' })).toBe('fail');
  });
  it('una noche en rojo cuenta como fallo y no suma', () => {
    const h: Habit = { ...base, frequency: { kind: 'daily' }, tracking: 'sleep', sleep: plan, createdAt: '2026-12-14' };
    const logs = [log('2026-12-14', { level: 'fail', sleep: { bed: '01:00', wake: '05:30' } }), log('2026-12-15', { sleep: { bed: '22:00', wake: '05:30' } })];
    const idx = indexLogs(logs);
    expect(habitRate(h, idx, '2026-12-14', '2026-12-15', '2026-12-15')).toMatchObject({ scheduled: 2, done: 1 });
    expect(streakOf(h, idx, '2026-12-15').current).toBe(1);
    expect(amountOf(h, logs[1])).toBe(7.5);
    expect(totals(h, logs, '2026-12-14', '2026-12-15')).toMatchObject({ days: 1, measured: 2, average: 6 });
  });
});

describe('tarjeta de la noche', () => {
  const plan = { bed: '22:00', latest: '22:30', wake: '05:30', minHours: 7 };
  const at = (d: number, h: number, m: number) => new Date(2026, 11, d, h, m);
  it('calcula con el reloj, también pasada la medianoche', () => {
    expect(nightView(plan, at(15, 21, 15), null)).toMatchObject({ toBed: 45, sleep: 495, lost: 0 });
    expect(nightView(plan, at(16, 0, 30), null)).toMatchObject({ inBed: null, sleep: 300, left: 300 });
    expect(nightView(plan, at(16, 1, 45), null)!.lost).toBe(0.5);
  });
  it('al acostarse, la proyección queda fija y lo que falta sigue bajando', () => {
    const start = at(15, 22, 30).getTime();
    expect(nightView(plan, at(16, 2, 0), start)).toMatchObject({ inBed: '22:30', sleep: 420, left: 210 });
  });
  it('reacciona al toque aunque el reloj de la pantalla vaya atrasado', () => {
    expect(nightView(plan, at(15, 22, 30), at(15, 22, 30).getTime() + 45_000)?.inBed).toBe('22:30');
  });
  it('de día no sale, y lo de anoche no cuenta para hoy', () => {
    expect(nightView(plan, at(16, 5, 30), null)).toBeNull();
    expect(nightView(plan, at(16, 15, 0), null)).toBeNull();
    expect(nightView(plan, at(16, 22, 0), at(16, 0, 45).getTime())?.inBed).toBeNull();
  });
});

describe('estudio y listas', () => {
  it('suma por área y tema', () => {
    const s = (area: string, topic: string, minutes: number) => ({ id: topic, area, topic, minutes });
    const logs = [log('2026-12-14', { study: [s('DaVinci', 'RBG', 30), s('Trading', 'YouTube', 10)] }), log('2026-12-15', { study: [s('DaVinci', 'RBG', 20), s('DaVinci', 'Práctica', 15)] })];
    expect(studyBreakdown(logs, '2026-12-14', '2026-12-20')).toEqual([
      { name: 'DaVinci', minutes: 65, topics: [{ name: 'RBG', minutes: 50 }, { name: 'Práctica', minutes: 15 }] },
      { name: 'Trading', minutes: 10, topics: [{ name: 'YouTube', minutes: 10 }] },
    ]);
  });
  it('lee la lista con hora', () => {
    expect(parseItems('7:00 Zinc\n19:00 Zinc\n\nAgua').map((i) => [i.id, i.time])).toEqual([['zinc', '07:00'], ['zinc-1900', '19:00'], ['agua', undefined]]);
  });
});

describe('comparar a la misma altura', () => {
  it('un martes se compara con lunes y martes', () => {
    expect(previousSlice(periodOf('semana', '2026-12-15'), '2026-12-15')).toEqual({ from: '2026-12-07', to: '2026-12-08' });
    expect(previousSlice(periodOf('mes', '2026-03-31'), '2026-03-31')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
  });
});

describe('hábitos nuevos', () => {
  beforeEach(async () => {
    for (const t of TABLES) await db.table(t).clear();
  });
  it('se agregan una vez y respetan lo editado', async () => {
    await addPack();
    await db.habits.update('pablo-estudio', { name: 'Mi estudio', updatedAt: 5 });
    await addPack();
    expect(await db.habits.count()).toBe(PACK.length);
    expect((await db.habits.get('pablo-estudio'))?.name).toBe('Mi estudio');
  });
  it('la copia va como versión 3 y se siguen aceptando las viejas', async () => {
    const b = await buildBackup();
    expect(b.version).toBe(3);
    expect(isBackupFile(b) && isBackupFile({ ...b, version: 1 })).toBe(true);
  });
  it('corrige los que empezaban un día después, sin perder lo editado', async () => {
    await addPack();
    await db.habits.update('pablo-estudio', { createdAt: '2026-12-16', minimum: 'mío', updatedAt: 5 });
    await addPack();
    expect(await db.habits.get('pablo-estudio')).toMatchObject({ createdAt: '2026-12-15', minimum: 'mío', updatedAt: 5 });
  });
  it('el día en que empieza no cuenta en contra', () => {
    const h: Habit = { ...base, frequency: { kind: 'daily' }, createdAt: '2026-12-15' };
    expect(habitRate(h, indexLogs([]), '2026-12-14', '2026-12-20', '2026-12-17')).toMatchObject({ scheduled: 1, done: 0 });
  });
  it('no repite la luz roja que Pablo ya creó, aunque llegue después', async () => {
    await addPack();
    await db.habits.add({ ...base, id: 'suyo', name: 'Luz roja en pelo' });
    await addPack();
    await addPack();
    expect(await db.habits.get('pablo-luz-pelo')).toBeUndefined();
    expect(await db.habits.get('pablo-luz-cara')).toBeTruthy();
  });
  it('pastillas: algunas = amarillo, todas = verde, ninguna = sin marca', async () => {
    await addPack();
    const h = (await db.habits.get('pablo-pastillas'))!;
    const ids = h.items!.map((i) => i.id);
    const level = async () => (await db.habitLogs.get([h.id, '2026-12-16']))?.level;
    await setChecked(h, '2026-12-16', ids.slice(0, 2));
    expect(await level()).toBe('minimum');
    await setChecked(h, '2026-12-16', ids);
    expect(await level()).toBe('full');
    await setChecked(h, '2026-12-16', []);
    expect(await level()).toBeUndefined();
  });
});
