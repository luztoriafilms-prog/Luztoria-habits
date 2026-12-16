import { describe, expect, it } from 'vitest';
import type { Habit, HabitLog, LogLevel } from '../src/db/types';
import {
  bestWeekday,
  categoryRates,
  habitRate,
  indexLogs,
  periodOf,
  shiftPeriod,
  streakOf,
  weekdayRates,
} from '../src/domain/stats';
import { addDays } from '../src/domain/dates';

const H = (over: Partial<Habit> = {}): Habit => ({
  id: 'h',
  name: 'x',
  icon: 'sparkles',
  color: '#fff',
  identity: '',
  frequency: { kind: 'daily' },
  minimum: 'algo',
  category: 'mente',
  order: 0,
  archived: 0,
  createdAt: '2026-12-01',
  updatedAt: 0,
  ...over,
});

/** Patrón desde el 1 de dic: x = completo, m = mínimo, . = fallo */
function logsFrom(pattern: string, habitId = 'h', start = '2026-12-01'): HabitLog[] {
  const out: HabitLog[] = [];
  [...pattern].forEach((c, i) => {
    if (c === '.') return;
    const level: LogLevel = c === 'm' ? 'minimum' : 'full';
    out.push({ habitId, date: addDays(start, i), level, updatedAt: 0 });
  });
  return out;
}

describe('racha: nunca fallar dos veces', () => {
  const streak = (pattern: string, today = addDays('2026-12-01', pattern.length - 1)) =>
    streakOf(H(), indexLogs(logsFrom(pattern)), today);

  it('cuenta días seguidos', () => {
    expect(streak('xxxx')).toMatchObject({ current: 4, best: 4, atRisk: false });
  });
  it('un fallo suelto no la rompe (pero no suma)', () => {
    expect(streak('xx.xx')).toMatchObject({ current: 4, best: 4 });
  });
  it('dos fallos seguidos la rompen', () => {
    expect(streak('xxx..xx')).toMatchObject({ current: 2, best: 3 });
  });
  it('la versión mínima cuenta', () => {
    expect(streak('xmmx')).toMatchObject({ current: 4 });
  });
  it('hoy sin marcar no es fallo', () => {
    // 4 días, hoy (el 5º) todavía no se marca
    expect(streak('xxxx.', '2026-12-05')).toMatchObject({ current: 4, atRisk: false });
  });
  it('avisa cuando está en riesgo', () => {
    // Ayer falló: si hoy también, se rompe
    expect(streak('xxx.', '2026-12-05')).toMatchObject({ current: 3, atRisk: true });
  });
  it('solo cuentan los días programados', () => {
    // Lunes/miércoles/viernes. 1 dic 2026 = martes.
    const h = H({ frequency: { kind: 'days', days: [1, 3, 5] } });
    // mié 2, vie 4, lun 7, mié 9 → todos hechos; los demás días no importan
    const logs = indexLogs(
      ['2026-12-02', '2026-12-04', '2026-12-07', '2026-12-09'].map((date) => ({
        habitId: 'h',
        date,
        level: 'full' as const,
        updatedAt: 0,
      })),
    );
    expect(streakOf(h, logs, '2026-12-10')).toMatchObject({ current: 4, best: 4 });
  });
});

describe('tasas', () => {
  it('excluye hoy si no se ha marcado', () => {
    const idx = indexLogs(logsFrom('xx.x'));
    const r = habitRate(H(), idx, '2026-12-01', '2026-12-31', '2026-12-05');
    expect(r).toMatchObject({ scheduled: 4, done: 3 });
  });
  it('no cuenta días antes de crear el hábito', () => {
    const r = habitRate(H({ createdAt: '2026-12-03' }), indexLogs([]), '2026-12-01', '2026-12-05', '2026-12-06');
    expect(r.scheduled).toBe(2); // el 3, día en que empieza, no cuenta en contra
  });
  it('no cuenta días después de archivar', () => {
    const h = H({ archived: 1, archivedAt: '2026-12-03' });
    expect(habitRate(h, indexLogs([]), '2026-12-01', '2026-12-10', '2026-12-11').scheduled).toBe(2);
  });
  it('por categoría', () => {
    const hs = [H({ id: 'a', category: 'cuerpo' }), H({ id: 'b', category: 'mente' })];
    const idx = indexLogs([...logsFrom('xx', 'a'), ...logsFrom('x.', 'b')]);
    const r = categoryRates(hs, idx, '2026-12-01', '2026-12-02', '2026-12-03');
    expect(r.map((c) => [c.category, c.rate.rate])).toEqual([
      ['cuerpo', 1],
      ['mente', 0.5],
    ]);
  });
  it('mejor día de la semana', () => {
    // 1 dic = martes: martes hecho, miércoles fallado
    const idx = indexLogs(logsFrom('x.'));
    const rates = weekdayRates([H()], idx, '2026-12-01', '2026-12-02', '2026-12-03');
    expect(bestWeekday(rates)).toBe(2);
  });
});

describe('periodos', () => {
  it('semana de lunes a domingo', () => {
    expect(periodOf('semana', '2026-12-17')).toMatchObject({ from: '2026-12-14', to: '2026-12-20' });
  });
  it('mes y año, y moverse entre ellos', () => {
    const m = periodOf('mes', '2026-12-17');
    expect(m).toMatchObject({ from: '2026-12-01', to: '2026-12-31', label: 'Diciembre 2026' });
    expect(shiftPeriod(m, 1)).toMatchObject({ from: '2027-01-01', to: '2027-01-31' });
    expect(shiftPeriod(periodOf('año', '2026-05-05'), -1)).toMatchObject({ from: '2025-01-01' });
  });
});
