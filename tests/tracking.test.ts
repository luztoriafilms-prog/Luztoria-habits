import { describe, expect, it } from 'vitest';
import type { Habit, HabitLog } from '../src/db/types';
import { amountOf, hasDetail, minimumAmount, nextRoutine, routineTimes, totalReps, totals, withUnit } from '../src/domain/tracking';

const base = { color: '', identity: '', frequency: { kind: 'daily' as const }, order: 0, archived: 0 as const, createdAt: '2026-12-01', updatedAt: 0 };
const leer: Habit = { ...base, id: 'leer', name: 'Leer', icon: 'book-open', minimum: 'Leer 1 página', target: { value: 10, unit: 'páginas' }, category: 'mente' };
const gym: Habit = { ...base, id: 'gym', name: 'Entrenar', icon: 'dumbbell', minimum: '10 sentadillas', target: { value: 60, unit: 'minutos' }, category: 'cuerpo' };
const log = (h: Habit, date: string, x: Partial<HabitLog> = {}): HabitLog => ({ habitId: h.id, date, level: 'full', updatedAt: 1, ...x });
const w = (routine: string, minutes?: number) => ({ routine, muscles: [], exercises: [], minutes });

describe('cantidades', () => {
  it('suma lo real: completo sin cantidad vale la meta, mínimo lo anotado', () => {
    const logs = [
      log(leer, '2026-12-14'),
      log(leer, '2026-12-15', { level: 'minimum', value: 2 }),
      log(leer, '2026-12-16', { level: 'minimum' }),
      log(leer, '2026-12-21', { value: 30 }),
    ];
    expect(totals(leer, logs, '2026-12-14', '2026-12-20')).toEqual({ total: 12, days: 3, minimum: 2, measured: 2, average: 6 });
    expect(totals(leer, logs, '2026-12-01', '2026-12-31').total).toBe(42);
  });
  it('no inventa la duración de un entreno', () => {
    expect(amountOf(gym, log(gym, '2026-12-14'))).toBeNull();
    expect(amountOf(gym, log(gym, '2026-12-14', { workout: w('pierna', 52) }))).toBe(52);
  });
  it('un toque no puede borrar algo anotado', () => {
    expect(hasDetail(leer, log(leer, 'd', { value: 10 }))).toBe(false);
    expect(hasDetail(leer, log(leer, 'd', { value: 4 }))).toBe(true);
    expect(hasDetail(gym, log(gym, 'd', { workout: w('casa') }))).toBe(true);
  });
  it('singular, plural y cantidad de la versión mínima', () => {
    expect(withUnit(1, 'páginas')).toBe('1 página');
    expect(withUnit(1, 'repeticiones')).toBe('1 repetición');
    expect(withUnit(1, 'veces')).toBe('1 vez');
    expect(minimumAmount(leer)).toBe(1);
    expect(minimumAmount(gym)).toBeNull();
  });
});

describe('rutina', () => {
  it('rota pecho → espalda → pierna, y entrenar en casa no la mueve', () => {
    expect(nextRoutine([], '2026-12-14')).toBe('pecho-triceps');
    const logs = [log(gym, '2026-12-14', { workout: w('pecho-triceps') }), log(gym, '2026-12-15', { workout: w('casa') })];
    expect(nextRoutine(logs, '2026-12-16')).toBe('espalda-biceps');
    expect(nextRoutine([log(gym, '2026-12-14', { workout: w('pierna') })], '2026-12-15')).toBe('pecho-triceps');
  });
  it('90 sentadillas en tres ángulos', () => {
    expect(totalReps([{ name: 'a', reps: 30 }, { name: 'b', reps: 30 }, { name: 'c', sets: 1, reps: 30 }])).toBe(90);
  });
  it('promedia cuánto demora cada rutina', () => {
    const logs = [50, 60].map((m, i) => log(gym, `2026-12-1${i}`, { workout: w('pierna', m) }));
    expect(routineTimes([...logs, log(gym, '2026-12-13', { workout: w('casa') })])).toEqual([
      { id: 'pierna', times: 2, avg: 55 },
      { id: 'casa', times: 1, avg: null },
    ]);
  });
});
