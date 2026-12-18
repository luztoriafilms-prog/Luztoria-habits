import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { BodyMeasure, Exercise, Habit, HabitLog } from '../src/db/types';
import { bmiOf, bodySummary } from '../src/domain/body';
import { absState, exerciseTrends, muscleOf, muscleStates, routineSummaries, strengthOf } from '../src/domain/strength';
import { addDays } from '../src/domain/dates';

const HOY = '2026-12-18';
const W = (date: string, routine: string, exercises: Exercise[], level: HabitLog['level'] = 'full'): HabitLog => ({
  habitId: 'g',
  date,
  level,
  updatedAt: 1,
  workout: { routine, muscles: routine === 'pecho-triceps' ? ['pecho', 'triceps'] : ['pierna'], exercises },
});

describe('Fuerza', () => {
  it('más repeticiones con el mismo peso es más fuerza', () => {
    expect(strengthOf({ name: 'x', weight: 60, reps: 10 })!).toBeGreaterThan(strengthOf({ name: 'x', weight: 60, reps: 6 })!);
    expect(strengthOf({ name: 'x', weight: 60, reps: 1 })).toBe(60);
    expect(strengthOf({ name: 'x', reps: 20 })).toBeNull();
  });

  it('adivina el músculo por el nombre, y lo elegido manda', () => {
    expect(muscleOf('Press banca', {})).toBe('pecho');
    expect(muscleOf('Curl femoral', {})).toBe('pierna');
    expect(muscleOf('Curl de bíceps', {})).toBe('biceps');
    expect(muscleOf('Elevaciones laterales', {})).toBe('hombro-lateral');
    expect(muscleOf('Jalón al pecho', {})).toBe('espalda');
    expect(muscleOf('Fondos', {})).toBe('triceps');
    expect(muscleOf('Máquina rara', {}, ['pierna'])).toBe('pierna');
    expect(muscleOf('Press  BANCA', { 'press banca': 'triceps' })).toBe('triceps');
  });

  it('compara las últimas 4 semanas con las 4 anteriores', () => {
    const logs = [
      W(addDays(HOY, -40), 'pecho-triceps', [{ name: 'Press banca', sets: 3, reps: 8, weight: 60 }, { name: 'Fondos', reps: 10, weight: 20 }]),
      W(addDays(HOY, -35), 'pecho-triceps', [{ name: 'Press banca', sets: 3, reps: 8, weight: 62.5 }, { name: 'Fondos', reps: 10, weight: 20 }]),
      W(addDays(HOY, -10), 'pecho-triceps', [{ name: 'press banca', sets: 3, reps: 8, weight: 70 }, { name: 'Fondos', reps: 10, weight: 15 }]),
      W(addDays(HOY, -3), 'pecho-triceps', [{ name: 'Press banca', sets: 3, reps: 6, weight: 70 }, { name: 'Fondos', reps: 10, weight: 20.2 }]),
      W(addDays(HOY, -2), 'pierna', [{ name: 'Sentadilla', reps: 8, weight: 80 }]),
      W(addDays(HOY, -1), 'pierna', [{ name: 'Sentadilla', reps: 8, weight: 999 }], 'fail'),
    ];
    const t = exerciseTrends(logs, HOY);
    const banca = t.find((x) => x.key === 'press banca')!;
    expect(banca.sessions).toHaveLength(4);
    expect(banca.trend).toBe('up');
    expect(banca.change!).toBeCloseTo(70 / 62.5 - 1, 2);
    expect(t.find((x) => x.name === 'Fondos')!.trend).toBe('flat');
    // Sentadilla solo tiene un día: no hay con qué comparar.
    expect(t.find((x) => x.name === 'Sentadilla')!.trend).toBe('none');

    const m = muscleStates(t);
    expect(m.pecho.trend).toBe('up');
    expect(m.triceps.trend).toBe('flat');
    expect(m.pierna).toBeUndefined();

    const r = routineSummaries(t, logs, HOY);
    expect(r.map((x) => [x.id, x.sessions, x.trend])).toEqual([
      ['pecho-triceps', 2, 'up'],
      ['espalda-biceps', 0, 'none'],
      ['pierna', 1, 'none'],
    ]);
  });

  it('si empezaste hace poco, compara con tu primer día', () => {
    const t = exerciseTrends(
      [W(addDays(HOY, -9), 'pierna', [{ name: 'Sentadilla', reps: 8, weight: 80 }]), W(addDays(HOY, -2), 'pierna', [{ name: 'Sentadilla', reps: 8, weight: 70 }])],
      HOY,
    );
    expect(t[0].trend).toBe('down');
  });

  it('el abdomen se mide por constancia', () => {
    const abs = { id: 'a', frequency: { kind: 'weekly', times: 5 } } as Habit;
    const L = (n: number) => Array.from({ length: n }, (_, i) => ({ habitId: 'a', date: addDays(HOY, -i), level: 'full', updatedAt: 1 }) as HabitLog);
    expect(absState(abs, L(18), HOY)!.trend).toBe('up');
    expect(absState(abs, L(12), HOY)!.trend).toBe('flat');
    expect(absState(abs, L(3), HOY)!.note).toBe('3 de 20');
    expect(absState(undefined, [], HOY)).toBeUndefined();
  });
});

describe('Medición corporal', () => {
  it('IMC con la estatura', () => {
    expect(bmiOf(80, 180)).toBe(24.7);
    expect(bmiOf(80)).toBeNull();
  });

  it('bajar grasa es bueno, subir músculo también; el peso no se juzga', () => {
    const M = (date: string, p: Partial<BodyMeasure>) => ({ id: date, date, updatedAt: 1, ...p }) as BodyMeasure;
    const s = bodySummary([M('2026-12-15', { weight: 80, fat: 20, muscle: 36 }), M('2026-11-01', { weight: 82, fat: 22, muscle: 35, visceral: 9 }), M('2026-12-01', { weight: 81, fat: 21.5, muscle: 34 })], 180);
    const get = (k: string) => s.find((x) => x.key === k)!;
    expect(get('fat')).toMatchObject({ now: 20, sinceLast: -1.5, sinceFirst: -2, mood: 'good' });
    expect(get('muscle')).toMatchObject({ sinceLast: 2, sinceFirst: 1, mood: 'good' });
    expect(get('weight').mood).toBe('neutral');
    expect(get('visceral')).toMatchObject({ now: 9, sinceFirst: null, mood: 'neutral' });
    expect(get('bmi').now).toBe(24.7);
    expect(s.find((x) => x.key === 'waist')).toBeUndefined();
  });
});
