import { db } from './schema';
import type { Book, Habit } from './types';
import { parseItems } from '../domain/tracking';

/** Primer día de estos hábitos. Fijo para que los dos dispositivos creen exactamente lo mismo. */
const START = '2026-12-15';
/** La primera versión los hacía empezar un día después y no salían en Hoy. */
const OLD_START = '2026-12-16';

type Extra = Pick<Habit, 'id' | 'name' | 'icon' | 'color' | 'identity' | 'frequency' | 'minimum' | 'category' | 'order'> & Partial<Habit>;

/** Hábitos que Pablo pidió el 15 de diciembre de 2026. */
export const PACK: Extra[] = [
  {
    id: 'pablo-sueno',
    name: 'Dormir bien',
    icon: 'moon',
    color: '#5B8DB8',
    identity: 'Soy alguien que protege su descanso',
    frequency: { kind: 'daily' },
    minimum: 'Estar en la cama a las 10:30',
    category: 'cuerpo',
    order: -1,
    tracking: 'sleep',
    sleep: { bed: '22:00', latest: '22:30', wake: '05:30', minHours: 7 },
    target: { value: 8, unit: 'horas' },
  },
  {
    id: 'pablo-estudio',
    name: 'Estudiar',
    icon: 'graduation-cap',
    color: '#C9A227',
    identity: 'Soy alguien que aprende algo nuevo todos los días',
    frequency: { kind: 'daily' },
    minimum: '10 minutos practicando en DaVinci',
    category: 'trabajo',
    order: 100,
    tracking: 'study',
    target: { value: 30, unit: 'minutos' },
    study: [
      { name: 'DaVinci Resolve', topics: ['RBG Escuela', 'La fábrica de contenido (Julio Carvajal)', 'Certificación de color (Blackmagic)', 'Práctica', 'YouTube'] },
      { name: 'Fotografía e iluminación', topics: ['Gustavo Pomar', 'Práctica', 'YouTube'] },
      { name: 'Trading e inversiones', topics: ['Curso de trading', 'TradingView', 'YouTube'] },
    ],
  },
  {
    id: 'pablo-pastillas',
    name: 'Pastillas',
    icon: 'pill',
    color: '#6BA368',
    identity: 'Soy alguien que cuida su cuerpo',
    frequency: { kind: 'daily' },
    minimum: 'Las del desayuno',
    category: 'cuerpo',
    order: 101,
    tracking: 'checklist',
    items: parseItems(
      '07:00 Multivitamínico (con el desayuno)\n07:00 Vitamina C (con el desayuno)\n07:00 Biotina (con el desayuno)\n12:30 Omega 3 (con el almuerzo)\n18:30 Zinc (con la cena)',
    ),
  },
  {
    id: 'pablo-minoxidil',
    name: 'Minoxidil',
    icon: 'droplets',
    color: '#7A9E9F',
    identity: 'Soy alguien que cuida su cabello',
    frequency: { kind: 'daily' },
    minimum: 'Aplicarlo aunque sea más tarde',
    category: 'cuerpo',
    order: 102,
    tracking: 'checklist',
    items: parseItems('06:00 En la mañana (cuero cabelludo seco)'),
  },
  {
    id: 'pablo-luz-cara',
    name: 'Luz roja en la cara',
    icon: 'smile',
    color: '#B85C5C',
    identity: 'Soy alguien que cuida su piel',
    frequency: { kind: 'weekly', times: 5 },
    minimum: '10 minutos',
    after: 'Después de acostarme',
    category: 'cuerpo',
    order: 103,
    tracking: 'simple',
    target: { value: 30, unit: 'minutos' },
  },
  {
    id: 'pablo-luz-pelo',
    name: 'Luz roja en el pelo',
    icon: 'sparkles',
    color: '#C56B8A',
    identity: 'Soy alguien que cuida su cabello',
    frequency: { kind: 'weekly', times: 5 },
    minimum: '10 minutos',
    after: 'Después de acostarme',
    category: 'cuerpo',
    order: 104,
    tracking: 'simple',
    target: { value: 30, unit: 'minutos' },
  },
  {
    id: 'pablo-video',
    name: 'Video cinematográfico',
    icon: 'film',
    color: '#D9822B',
    identity: 'Soy alguien que crea cine cada semana',
    frequency: { kind: 'weekly', times: 1 },
    minimum: 'Grabar un plano cuidado',
    category: 'trabajo',
    order: 105,
    tracking: 'simple',
  },
];

const ownHairLight = (h: Habit) => !h.id.startsWith('pablo-') && /luz roja/i.test(h.name) && !/cara|rostro/i.test(h.name);

const FIRST_BOOK: Book = {
  id: 'vivir-intencionalmente',
  title: 'Vivir intencionalmente',
  author: 'John C. Maxwell',
  pages: 276,
  createdAt: 0,
  updatedAt: 0,
};

/** Pasa el hábito de leer a «libro, páginas y tiempo», una sola vez, y agrega el primer libro. */
async function upgradeReading(): Promise<void> {
  if (!(await db.books.get(FIRST_BOOK.id)) && !(await db.tombstones.get(`books|${FIRST_BOOK.id}`))) await db.books.add(FIRST_BOOK);
  const active = (await db.habits.toArray()).filter((h) => !h.archived);
  if (active.some((h) => h.readingReady || h.tracking === 'reading')) return;
  const h = active.find((x) => x.id === 'ejemplo-leer') ?? active.find((x) => /^(leer|lectura)/i.test(x.name));
  // Sin tocar updatedAt, para no pisar lo que editó en el otro dispositivo.
  if (h) await db.habits.update(h.id, { tracking: 'reading', readingReady: true });
}

/**
 * Agrega los hábitos nuevos una sola vez. Pablo ya había creado el de luz roja
 * para el pelo: si aparece (acá o al sincronizar), el mío se retira mientras
 * siga sin usarse, para que no salga repetido.
 */
export async function addPack(): Promise<void> {
  await db.transaction('rw', [db.habits, db.habitLogs, db.tombstones, db.books], async () => {
    await upgradeReading();
    for (const h of PACK) {
      const cur = await db.habits.get(h.id);
      // Sin tocar updatedAt: cada dispositivo lo corrige solo y no pisa ediciones del otro.
      if (cur?.createdAt === OLD_START) await db.habits.update(h.id, { createdAt: START });
      if (cur || (await db.tombstones.get(`habits|${h.id}`))) continue;
      await db.habits.add({ ...h, archived: 0, createdAt: START, updatedAt: 0 });
    }
    const mine = await db.habits.get('pablo-luz-pelo');
    if (!mine || mine.updatedAt > 0 || (await db.habitLogs.where('habitId').equals(mine.id).count())) return;
    if (!(await db.habits.toArray()).some((h) => ownHairLight(h) && !h.archived)) return;
    await db.habits.delete(mine.id);
    await db.tombstones.put({ id: `habits|${mine.id}`, table: 'habits', key: mine.id, deletedAt: Date.now() });
  });
}
