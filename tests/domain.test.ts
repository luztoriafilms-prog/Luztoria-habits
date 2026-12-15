import { describe, expect, it } from 'vitest';
import { addDays, dateRange, greeting, toISODate, weekday, weekStart } from '../src/domain/dates';
import { dayProgress, describeFrequency, habitsForDay, isScheduled } from '../src/domain/schedule';
import { formatInt, formatMoney, parseMoney } from '../src/domain/format';
import type { Habit, HabitLog } from '../src/db/types';

describe('fechas', () => {
  it('usa la fecha local, no UTC', () => {
    // 11:30 p. m. en Costa Rica ya es el día siguiente en UTC.
    expect(toISODate(new Date(2026, 11, 14, 23, 30))).toBe('2026-12-14');
  });
  it('suma días cruzando meses y años', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('lunes = 1, domingo = 7', () => {
    expect(weekday('2026-12-14')).toBe(1); // lunes
    expect(weekday('2026-12-20')).toBe(7); // domingo
  });
  it('la semana empieza el lunes', () => {
    expect(weekStart('2026-12-20')).toBe('2026-12-14');
    expect(weekStart('2026-12-14')).toBe('2026-12-14');
  });
  it('saluda según la hora', () => {
    const at = (h: number) => greeting(new Date(2026, 11, 14, h, 30));
    expect(at(7)).toBe('Buenos días');
    expect(at(14)).toBe('Buenas tardes');
    expect(at(20)).toBe('Buenas noches');
    expect(at(1)).toBe('Buenas noches');
  });
  it('rango inclusivo', () => {
    expect(dateRange('2026-12-30', '2027-01-02')).toHaveLength(4);
  });
});

const habit = (over: Partial<Habit>): Habit => ({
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
  createdAt: '2026-01-01',
  updatedAt: 0,
  ...over,
});

describe('frecuencia', () => {
  it('días específicos', () => {
    const lmv = { kind: 'days' as const, days: [1, 3, 5] as (1 | 3 | 5)[] };
    expect(isScheduled(lmv, '2026-12-14')).toBe(true); // lunes
    expect(isScheduled(lmv, '2026-12-15')).toBe(false); // martes
    expect(describeFrequency({ kind: 'days', days: [1, 2, 3, 4, 5] })).toBe('Entre semana');
  });
  it('excluye archivados y los creados después', () => {
    const list = [
      habit({ id: 'a' }),
      habit({ id: 'b', archived: 1 }),
      habit({ id: 'c', createdAt: '2026-12-20' }),
    ];
    expect(habitsForDay(list, '2026-12-14').map((h) => h.id)).toEqual(['a']);
  });
  it('la versión mínima cuenta en el avance del día', () => {
    const hs = [habit({ id: 'a' }), habit({ id: 'b' })];
    const logs: HabitLog[] = [{ habitId: 'a', date: 'd', level: 'minimum', updatedAt: 0 }];
    expect(dayProgress(hs, logs)).toBe(0.5);
  });
});

describe('formato de Costa Rica', () => {
  const norm = (s: string) => s.replace(/[  ]/g, ' ');
  it('separa miles también con 4 cifras', () => {
    expect(norm(formatInt(1500))).toBe('1 500');
    expect(norm(formatInt(15000))).toBe('15 000');
  });
  it('montos con coma decimal', () => {
    expect(norm(formatMoney(1500050, 'CRC'))).toBe('₡15 000,50');
    expect(norm(formatMoney(150000, 'USD'))).toBe('$1 500,00');
  });
  it('entiende lo que se escribe', () => {
    expect(parseMoney('15 000,50')).toBe(1500050);
    expect(parseMoney('15.000,50')).toBe(1500050);
    expect(parseMoney('15000.5')).toBe(1500050);
    expect(parseMoney('15.000')).toBe(1500000);
    expect(parseMoney('1,5')).toBe(150);
    expect(parseMoney('₡2 500')).toBe(250000);
    expect(parseMoney('hola')).toBeNull();
  });
});
