import { db } from './schema';
import type { BodyMeasure } from './types';
import { createHabit } from './actions';
import { exerciseKey } from '../domain/strength';

/** Guarda una medición nueva o corregida. */
export async function saveMeasure(m: Omit<BodyMeasure, 'updatedAt'>): Promise<void> {
  await db.transaction('rw', [db.measures, db.tombstones], async () => {
    await db.measures.put({ ...m, updatedAt: Date.now() });
    await db.tombstones.delete(`measures|${m.id}`);
  });
}

export async function deleteMeasure(id: string): Promise<void> {
  await db.transaction('rw', [db.measures, db.tombstones], async () => {
    await db.measures.delete(id);
    await db.tombstones.put({ id: `measures|${id}`, table: 'measures', key: id, deletedAt: Date.now() });
  });
}

/** A qué músculo va un ejercicio, elegido a mano. Sin músculo, vuelve a adivinarse por el nombre. */
export async function setExerciseMuscle(name: string, muscle: string | null): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    const row = await db.settings.get('exerciseMuscles');
    const map = { ...((row?.value as Record<string, string>) ?? {}) };
    if (muscle) map[exerciseKey(name)] = muscle;
    else delete map[exerciseKey(name)];
    await db.settings.put({ key: 'exerciseMuscles', value: map, updatedAt: Date.now() });
  });
}

/** Abdominales: 10 minutos, 5 veces por semana. */
export function addAbs(): Promise<string> {
  return createHabit({
    name: 'Abdominales',
    icon: 'flame',
    color: '#d0884a',
    identity: 'Soy alguien que cuida su cuerpo y su fuerza',
    frequency: { kind: 'weekly', times: 5 },
    target: { value: 10, unit: 'minutos' },
    minimum: '5 minutos',
    category: 'cuerpo',
    tracking: 'simple',
  });
}
