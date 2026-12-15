import { describe, expect, it } from 'vitest';
import type { Goal, HabitLog } from '../src/db/types';
import { goalProgress, parseKeywords, pickOfDay, yearElapsed } from '../src/domain/vision';

const goal = (measure: Goal['measure'], over: Partial<Goal> = {}): Goal => ({
  id: 'g',
  year: 2026,
  title: 't',
  why: '',
  area: 'mente',
  measure,
  done: 0,
  order: 0,
  createdAt: 0,
  updatedAt: 0,
  ...over,
});

describe('metas', () => {
  it('avance manual', () => {
    expect(goalProgress(goal({ kind: 'number', target: 24, unit: 'libros', current: 6 }), []).value).toBe(0.25);
  });
  it('avance por hábito solo cuenta ese año', () => {
    const logs: HabitLog[] = [
      { habitId: 'h', date: '2026-03-01', level: 'full', updatedAt: 0 },
      { habitId: 'h', date: '2026-03-02', level: 'minimum', updatedAt: 0 },
      { habitId: 'h', date: '2025-12-31', level: 'full', updatedAt: 0 },
      { habitId: 'x', date: '2026-03-01', level: 'full', updatedAt: 0 },
    ];
    expect(goalProgress(goal({ kind: 'habit', habitId: 'h', target: 4 }), logs)).toMatchObject({ current: 2, value: 0.5 });
  });
  it('una meta marcada como lograda está al 100 %', () => {
    expect(goalProgress(goal({ kind: 'check' }, { done: 1 }), []).value).toBe(1);
  });
  it('cuánto del año ya pasó', () => {
    expect(yearElapsed(2026, '2026-01-01')).toBeLessThan(0.01);
    expect(yearElapsed(2026, '2026-07-02')).toBeCloseTo(0.5, 1);
    expect(yearElapsed(2025, '2026-03-01')).toBe(1);
  });
});

describe('afirmaciones', () => {
  it('palabras clave entre asteriscos', () => {
    expect(parseKeywords('Soy *constante* y *creativo*.')).toEqual([
      { text: 'Soy ', key: false },
      { text: 'constante', key: true },
      { text: ' y ', key: false },
      { text: 'creativo', key: true },
      { text: '.', key: false },
    ]);
  });
  it('una distinta cada día, en orden', () => {
    const list = ['a', 'b', 'c'];
    const d1 = pickOfDay(list, '2026-12-14');
    const d2 = pickOfDay(list, '2026-12-15');
    expect(d1).not.toBe(d2);
    expect(pickOfDay(list, '2026-12-17')).toBe(d1);
    expect(pickOfDay([], '2026-12-14')).toBeUndefined();
  });
});
