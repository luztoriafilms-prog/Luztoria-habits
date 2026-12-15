import { db } from './schema';
import type { Goal, Vision } from './types';

async function tombstone(table: string, key: string) {
  await db.tombstones.put({ id: `${table}|${key}`, table, key, deletedAt: Date.now() });
}

export async function saveVision(year: number, patch: Partial<Omit<Vision, 'year' | 'updatedAt'>>) {
  const current = (await db.visions.get(year)) ?? { year, word: '', statement: '', updatedAt: 0 };
  await db.visions.put({ ...current, ...patch, year, updatedAt: Date.now() });
}

export type GoalDraft = Pick<Goal, 'title' | 'why' | 'area' | 'measure' | 'year'>;

export async function createGoal(draft: GoalDraft): Promise<string> {
  const id = crypto.randomUUID();
  const last = await db.goals.where('year').equals(draft.year).toArray();
  await db.goals.add({
    ...draft,
    id,
    done: 0,
    order: last.length,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });
  return id;
}

export async function updateGoal(id: string, patch: Partial<Goal>) {
  const current = await db.goals.get(id);
  if (!current) return;
  await db.goals.put({ ...current, ...patch, id, updatedAt: Date.now() });
}

export async function deleteGoal(id: string) {
  await db.goals.delete(id);
  await tombstone('goals', id);
}

/** Suma o resta al avance manual de una meta numérica. */
export async function bumpGoal(id: string, delta: number) {
  const g = await db.goals.get(id);
  if (!g || g.measure.kind !== 'number') return;
  const current = Math.max(0, Math.round((g.measure.current + delta) * 100) / 100);
  await updateGoal(id, { measure: { ...g.measure, current } });
}

export async function addAffirmation(text: string) {
  const all = await db.affirmations.toArray();
  await db.affirmations.add({
    id: crypto.randomUUID(),
    text: text.trim(),
    order: all.length ? Math.max(...all.map((a) => a.order)) + 1 : 0,
    archived: 0,
    updatedAt: Date.now(),
  });
}

export async function updateAffirmation(id: string, text: string) {
  const a = await db.affirmations.get(id);
  if (a) await db.affirmations.put({ ...a, text: text.trim(), updatedAt: Date.now() });
}

export async function deleteAffirmation(id: string) {
  await db.affirmations.delete(id);
  await tombstone('affirmations', id);
}
