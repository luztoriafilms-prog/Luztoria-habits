import type { CheckItem, Gap, Habit, ISODate } from '../db/types';
import { addDays } from './dates';

/* Lo que «no tengo»: se gastó y hay que comprarlo. Esos días no cuentan en contra. */

export const isOut = (i: CheckItem, date: ISODate) => (i.gaps ?? []).some((g) => g.from <= date && (!g.to || date <= g.to));

/** Lo de la lista que sí había ese día. */
export const itemsOn = (h: Habit, date: ISODate) => (h.items ?? []).filter((i) => !isOut(i, date));

/** ¿Ese día faltaba todo lo de la lista, o solo algo? */
export function missingOn(h: Habit, date: ISODate): 'all' | 'some' | null {
  if (h.tracking !== 'checklist' || !h.items?.length) return null;
  const n = itemsOn(h, date).length;
  return n === 0 ? 'all' : n < h.items.length ? 'some' : null;
}

/**
 * Marca o quita «no tengo». Con `onward` vale de ese día en adelante (hasta
 * volver a tener); si no, solo corrige ese día.
 */
export function setGap(gaps: Gap[], date: ISODate, out: boolean, onward: boolean): Gap[] {
  const res: Gap[] = [];
  for (const g of gaps) {
    if (g.to && g.to < date) {
      res.push(g);
      continue;
    }
    if (g.from < date) res.push({ from: g.from, to: addDays(date, -1) });
    // Lo que sigue después de ese día solo se conserva al corregir un día suelto.
    const from = g.from > date ? g.from : addDays(date, 1);
    if (!onward && (!g.to || from <= g.to)) res.push({ ...g, from });
  }
  if (out) res.push(onward ? { from: date } : { from: date, to: date });
  return res.sort((a, b) => a.from.localeCompare(b.from));
}
