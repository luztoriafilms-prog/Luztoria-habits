import type { Currency, FinanceCategory, ISODate, Transaction, TxType } from '../db/types';
import { fromISODate, toISODate } from './dates';

/** Monto del movimiento en la moneda pedida (céntimos), usando SU tipo de cambio. */
export function amountIn(tx: Transaction, currency: Currency): number {
  if (tx.currency === currency) return tx.amount;
  return currency === 'CRC' ? Math.round(tx.amount * tx.fxRate) : Math.round(tx.amount / tx.fxRate);
}

export interface MonthSummary {
  ingreso: number;
  gasto: number;
  inversion: number;
  /** ingresos − gastos − inversión: lo que queda libre */
  balance: number;
  count: number;
}

export function summarize(txs: Transaction[], currency: Currency): MonthSummary {
  const s = { ingreso: 0, gasto: 0, inversion: 0, balance: 0, count: txs.length };
  for (const t of txs) s[t.type] += amountIn(t, currency);
  s.balance = s.ingreso - s.gasto - s.inversion;
  return s;
}

export function monthRange(month: string): { from: ISODate; to: ISODate } {
  const d = fromISODate(`${month}-01`);
  return { from: `${month}-01`, to: toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0)) };
}

export function shiftMonth(month: string, n: number): string {
  const d = fromISODate(`${month}-01`);
  return toISODate(new Date(d.getFullYear(), d.getMonth() + n, 1)).slice(0, 7);
}

export function inMonth(txs: Transaction[], month: string): Transaction[] {
  return txs.filter((t) => t.date.startsWith(month));
}

/** Total por categoría de un tipo, de mayor a menor. */
export function byCategory(
  txs: Transaction[],
  categories: FinanceCategory[],
  type: TxType,
  currency: Currency,
): { category: FinanceCategory; total: number; share: number }[] {
  const totals = new Map<string, number>();
  for (const t of txs) {
    if (t.type !== type) continue;
    totals.set(t.categoryId, (totals.get(t.categoryId) ?? 0) + amountIn(t, currency));
  }
  const sum = [...totals.values()].reduce((a, b) => a + b, 0);
  const fallback = (id: string): FinanceCategory => ({
    id,
    name: 'Sin categoría',
    type,
    icon: 'plus',
    color: '#7d786f',
    order: 999,
    archived: 1,
    updatedAt: 0,
  });
  return [...totals.entries()]
    .map(([id, total]) => ({
      category: categories.find((c) => c.id === id) ?? fallback(id),
      total,
      share: sum ? total / sum : 0,
    }))
    .sort((a, b) => b.total - a.total);
}

/** Últimos 12 meses terminando en `month`. */
export function trend12(txs: Transaction[], month: string, currency: Currency) {
  return Array.from({ length: 12 }, (_, i) => {
    const m = shiftMonth(month, i - 11);
    return { month: m, ...summarize(inMonth(txs, m), currency) };
  });
}

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const TYPE_LABEL: Record<TxType, string> = { gasto: 'Gasto', ingreso: 'Ingreso', inversion: 'Inversión' };

/**
 * CSV para Excel en español: separador ";" y coma decimal, con BOM para que
 * respete las tildes.
 */
export function toCSV(txs: Transaction[], categories: FinanceCategory[]): string {
  const dec = (minor: number) => (minor / 100).toFixed(2).replace('.', ',');
  const head = ['Fecha', 'Tipo', 'Categoría', 'Monto', 'Moneda', 'Tipo de cambio', 'Monto en colones', 'Nota'];
  const rows = [...txs]
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    .map((t) =>
      [
        t.date,
        TYPE_LABEL[t.type],
        categories.find((c) => c.id === t.categoryId)?.name ?? '',
        dec(t.amount),
        t.currency,
        String(t.fxRate).replace('.', ','),
        dec(amountIn(t, 'CRC')),
        t.note ?? '',
      ]
        .map(csvCell)
        .join(';'),
    );
  return '﻿' + [head.join(';'), ...rows].join('\r\n');
}
