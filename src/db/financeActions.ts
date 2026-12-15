import { db } from './schema';
import type { FinanceCategory, Transaction, TxType } from './types';
import { getSetting } from './actions';

async function tombstone(table: string, key: string) {
  await db.tombstones.put({ id: `${table}|${key}`, table, key, deletedAt: Date.now() });
}

export const DEFAULT_FX = 505;

export async function currentFx(): Promise<number> {
  return (await getSetting<{ crcPerUsd: number }>('fx', { crcPerUsd: DEFAULT_FX })).crcPerUsd;
}

export type TxDraft = Pick<Transaction, 'type' | 'amount' | 'currency' | 'categoryId' | 'date' | 'note'>;

export async function createTx(draft: TxDraft): Promise<void> {
  await db.transactions.add({
    ...draft,
    id: crypto.randomUUID(),
    fxRate: await currentFx(),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });
}

/** Al editar se conserva el tipo de cambio original, salvo que cambie la moneda. */
export async function updateTx(id: string, draft: TxDraft): Promise<void> {
  const cur = await db.transactions.get(id);
  if (!cur) return;
  const fxRate = cur.currency === draft.currency ? cur.fxRate : await currentFx();
  const next: Transaction = { ...cur, ...draft, fxRate, updatedAt: Date.now() };
  if (!draft.note) delete next.note;
  await db.transactions.put(next);
}

export async function deleteTx(id: string): Promise<void> {
  await db.transactions.delete(id);
  await tombstone('transactions', id);
}

export async function saveCategory(cat: Partial<FinanceCategory> & { type: TxType; name: string }): Promise<void> {
  if (cat.id) {
    const cur = await db.financeCategories.get(cat.id);
    if (cur) await db.financeCategories.put({ ...cur, ...cat, id: cur.id, updatedAt: Date.now() });
    return;
  }
  const same = await db.financeCategories.where('type').equals(cat.type).toArray();
  await db.financeCategories.add({
    id: crypto.randomUUID(),
    icon: 'plus',
    color: '#C9A227',
    archived: 0,
    ...cat,
    order: same.length,
    updatedAt: Date.now(),
  });
}

/** Archivar: deja de ofrecerse, pero los movimientos viejos conservan su nombre. */
export async function setCategoryArchived(id: string, archived: boolean): Promise<void> {
  const cur = await db.financeCategories.get(id);
  if (cur) await db.financeCategories.put({ ...cur, archived: archived ? 1 : 0, updatedAt: Date.now() });
}

export function downloadText(filename: string, text: string, mime = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
