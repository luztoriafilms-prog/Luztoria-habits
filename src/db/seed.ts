import { db } from './schema';
import type { FinanceCategory, Habit, Setting } from './types';
import { livedDay } from '../domain/dates';

/**
 * Hábitos de ejemplo mientras Pablo pasa su lista. Se editan o archivan
 * desde la pantalla Hábitos.
 */
function seedHabits(now: number): Habit[] {
  const createdAt = livedDay();
  const base = { archived: 0 as const, createdAt, updatedAt: now };
  return [
    {
      ...base,
      id: 'ejemplo-leer',
      name: 'Leer',
      icon: 'book-open',
      color: '#C9A227',
      identity: 'Soy alguien que lee todos los días',
      frequency: { kind: 'daily' },
      target: { value: 10, unit: 'páginas' },
      minimum: 'Leer 1 página',
      after: 'Después de servirme el café',
      category: 'mente',
      order: 0,
    },
    {
      ...base,
      id: 'ejemplo-entrenar',
      name: 'Entrenar',
      icon: 'dumbbell',
      color: '#D9822B',
      identity: 'Soy alguien que cuida su cuerpo',
      frequency: { kind: 'days', days: [1, 2, 3, 4, 5] },
      target: { value: 60, unit: 'minutos' },
      minimum: 'Ponerme la ropa y hacer 10 sentadillas',
      category: 'cuerpo',
      order: 1,
    },
    {
      ...base,
      id: 'ejemplo-meditar',
      name: 'Meditar',
      icon: 'wind',
      color: '#7A9E9F',
      identity: 'Soy alguien que vive con calma',
      frequency: { kind: 'daily' },
      target: { value: 10, unit: 'minutos' },
      minimum: '3 respiraciones profundas',
      after: 'Después de levantarme',
      category: 'espiritu',
      order: 2,
    },
    {
      ...base,
      id: 'ejemplo-trabajo-profundo',
      name: 'Trabajo profundo',
      icon: 'clapperboard',
      color: '#B85C5C',
      identity: 'Soy alguien que termina lo que empieza',
      frequency: { kind: 'days', days: [1, 2, 3, 4, 5] },
      target: { value: 90, unit: 'minutos' },
      minimum: 'Abrir el proyecto y trabajar 10 minutos',
      category: 'trabajo',
      order: 3,
    },
    {
      ...base,
      id: 'ejemplo-llamar',
      name: 'Llamar a alguien querido',
      icon: 'phone',
      color: '#8E7CC3',
      identity: 'Soy alguien presente para los suyos',
      frequency: { kind: 'days', days: [7] },
      minimum: 'Mandar un mensaje',
      category: 'relaciones',
      order: 4,
    },
  ];
}

function seedFinanceCategories(now: number): FinanceCategory[] {
  const make = (
    type: FinanceCategory['type'],
    names: [string, string, string][],
  ): FinanceCategory[] =>
    names.map(([name, icon, color], order) => ({
      id: `cat-${type}-${order}`,
      name,
      type,
      icon,
      color,
      order,
      archived: 0,
      updatedAt: now,
    }));
  return [
    ...make('gasto', [
      ['Súper', 'shopping-cart', '#C9A227'],
      ['Vivienda', 'house', '#B85C5C'],
      ['Servicios', 'zap', '#D9822B'],
      ['Transporte', 'car', '#7A9E9F'],
      ['Salud', 'heart-pulse', '#C56B8A'],
      ['Suscripciones', 'repeat', '#8E7CC3'],
      ['Entretenimiento', 'popcorn', '#5B8DB8'],
      ['Educación', 'graduation-cap', '#6BA368'],
      ['Equipo y software', 'camera', '#A0A0A0'],
    ]),
    ...make('ingreso', [
      ['Salario', 'briefcase', '#6BA368'],
      ['Proyectos', 'clapperboard', '#C9A227'],
      ['Otros', 'plus', '#A0A0A0'],
    ]),
    ...make('inversion', [
      ['Ahorro', 'piggy-bank', '#C9A227'],
      ['Fondos', 'trending-up', '#6BA368'],
    ]),
  ];
}

function seedSettings(now: number): Setting[] {
  const s = (key: string, value: unknown): Setting => ({ key, value, updatedAt: now });
  return [
    s('profile', { name: 'Pablo' }),
    s('fx', { crcPerUsd: 505 }),
    s('weekStartsOn', 1),
    s('pomodoro', { focus: 25, short: 5, long: 15, longEvery: 4 }),
    s('haptics', true),
    s('seeded', true),
  ];
}

/**
 * Pablo pidió 10 páginas por día y entrenar 5 veces por semana. Si el hábito de
 * ejemplo sigue sin tocarse (updatedAt 0) se actualiza; si ya lo editó, se respeta.
 */
export async function refreshUntouchedSeeds(): Promise<void> {
  await db.transaction('rw', db.habits, async () => {
    for (const s of seedHabits(0).filter((h) => h.id === 'ejemplo-leer' || h.id === 'ejemplo-entrenar')) {
      const cur = await db.habits.get(s.id);
      if (cur && cur.updatedAt === 0) await db.habits.update(s.id, { target: s.target, frequency: s.frequency });
    }
  });
}

/** Carga los datos iniciales solo la primera vez. */
export async function ensureSeeded(): Promise<void> {
  await db.transaction('rw', [db.settings, db.habits, db.financeCategories], async () => {
    if (await db.settings.get('seeded')) return;
    // Fecha 0: así, al fusionar un respaldo, cualquier cambio tuyo gana sobre
    // los datos de ejemplo del otro dispositivo, y no se duplican.
    const now = 0;
    await db.habits.bulkAdd(seedHabits(now));
    await db.financeCategories.bulkAdd(seedFinanceCategories(now));
    await db.settings.bulkPut(seedSettings(now));
  });
}
