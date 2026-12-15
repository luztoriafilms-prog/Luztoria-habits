import { describe, expect, it } from 'vitest';
import type { FinanceCategory, FocusSession, Transaction } from '../src/db/types';
import { amountIn, byCategory, shiftMonth, summarize, toCSV, trend12 } from '../src/domain/finance';
import { focusTotals, formatClock, formatDuration, nextPhase, remainingMs, DEFAULT_POMODORO } from '../src/domain/focus';

const tx = (over: Partial<Transaction>): Transaction => ({
  id: Math.random().toString(),
  type: 'gasto',
  amount: 100000,
  currency: 'CRC',
  fxRate: 500,
  categoryId: 'c1',
  date: '2026-12-10',
  createdAt: 0,
  updatedAt: 0,
  ...over,
});

const cat = (id: string, name: string): FinanceCategory => ({
  id,
  name,
  type: 'gasto',
  icon: 'plus',
  color: '#fff',
  order: 0,
  archived: 0,
  updatedAt: 0,
});

describe('finanzas', () => {
  it('convierte con el tipo de cambio guardado en cada movimiento', () => {
    const usd = tx({ amount: 1000, currency: 'USD', fxRate: 510 }); // $10,00
    expect(amountIn(usd, 'CRC')).toBe(510000); // ₡5 100,00
    expect(amountIn(tx({ amount: 510000, fxRate: 510 }), 'USD')).toBe(1000);
  });
  it('resumen del mes', () => {
    const s = summarize(
      [
        tx({ type: 'ingreso', amount: 50000000 }),
        tx({ type: 'gasto', amount: 20000000 }),
        tx({ type: 'inversion', amount: 5000000 }),
        tx({ type: 'gasto', amount: 1000, currency: 'USD', fxRate: 500 }),
      ],
      'CRC',
    );
    expect(s).toMatchObject({ ingreso: 50000000, gasto: 20500000, inversion: 5000000, balance: 24500000 });
  });
  it('gasto por categoría con porcentaje', () => {
    const r = byCategory(
      [tx({ categoryId: 'a', amount: 300 }), tx({ categoryId: 'b', amount: 100 }), tx({ type: 'ingreso', categoryId: 'z' })],
      [cat('a', 'Súper'), cat('b', 'Transporte')],
      'gasto',
      'CRC',
    );
    expect(r.map((x) => [x.category.name, x.share])).toEqual([
      ['Súper', 0.75],
      ['Transporte', 0.25],
    ]);
  });
  it('tendencia de 12 meses cruzando el año', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    const t = trend12([tx({ date: '2026-01-15' })], '2026-12', 'CRC');
    expect(t).toHaveLength(12);
    expect(t[0].month).toBe('2026-01');
    expect(t[0].gasto).toBe(100000);
  });
  it('CSV para Excel en español', () => {
    const csv = toCSV([tx({ amount: 1550050, note: 'Súper; semana' })], [cat('c1', 'Súper')]);
    const lines = csv.replace('﻿', '').split('\r\n');
    expect(lines[0]).toBe('Fecha;Tipo;Categoría;Monto;Moneda;Tipo de cambio;Monto en colones;Nota');
    expect(lines[1]).toBe('2026-12-10;Gasto;Súper;15500,50;CRC;500;15500,50;"Súper; semana"');
  });
});

describe('focus', () => {
  it('cada 4 pomodoros toca descanso largo', () => {
    expect(nextPhase({ phase: 'focus', cycle: 0, running: false }, DEFAULT_POMODORO)).toEqual({ phase: 'short', cycle: 1 });
    expect(nextPhase({ phase: 'focus', cycle: 3, running: false }, DEFAULT_POMODORO)).toEqual({ phase: 'long', cycle: 4 });
    expect(nextPhase({ phase: 'short', cycle: 1, running: false }, DEFAULT_POMODORO).phase).toBe('focus');
  });
  it('el tiempo restante sigue al reloj aunque se recargue la app', () => {
    const s = { phase: 'focus' as const, cycle: 0, running: true, endsAt: 1_000_000 };
    expect(remainingMs(s, DEFAULT_POMODORO, 1_000_000 - 90_000)).toBe(90_000);
    expect(remainingMs(s, DEFAULT_POMODORO, 2_000_000)).toBe(0);
    expect(formatClock(90_000)).toBe('01:30');
    expect(formatClock(25 * 60_000)).toBe('25:00');
  });
  it('minutos de hoy, semana y mes', () => {
    const s = (date: string, minutes: number): FocusSession => ({
      id: date + minutes, date, minutes, planned: 25, startedAt: 0, completed: true, updatedAt: 0,
    });
    const list = [s('2026-12-14', 25), s('2026-12-14', 25), s('2026-12-13', 50), s('2026-12-01', 10)];
    expect(focusTotals(list, '2026-12-14')).toEqual({ today: 50, week: 50, month: 110 });
    expect(formatDuration(85)).toBe('1 h 25 min');
    expect(formatDuration(40)).toBe('40 min');
  });
});

import { reviewDue, weekLabel } from '../src/domain/review';
describe('revisión semanal', () => {
  it('el domingo toca la semana en curso; lunes a miércoles, la anterior si falta', () => {
    expect(reviewDue('2026-12-13', () => false)).toBe('2026-12-07'); // domingo
    expect(reviewDue('2026-12-13', () => true)).toBeNull();
    expect(reviewDue('2026-12-14', () => false)).toBe('2026-12-07'); // lunes
    expect(reviewDue('2026-12-17', () => false)).toBeNull(); // jueves
  });
  it('etiqueta de la semana', () => {
    expect(weekLabel('2026-12-07')).toBe('7 – 13 dic');
    expect(weekLabel('2026-12-28')).toBe('28 dic – 3 ene');
  });
});

import { backupDue } from '../src/features/settings/backupReminder';
describe('recordatorio de respaldo', () => {
  const D = 86_400_000;
  it('cada 7 días, y se puede posponer', () => {
    expect(backupDue({ lastBackupAt: 0 + 1, now: 6 * D })).toBe(false);
    expect(backupDue({ lastBackupAt: 1, now: 8 * D })).toBe(true);
    expect(backupDue({ lastBackupAt: null, firstUseAt: 1, now: 8 * D })).toBe(true);
    expect(backupDue({ lastBackupAt: 1, now: 8 * D, snoozedUntil: 9 * D })).toBe(false);
  });
});
