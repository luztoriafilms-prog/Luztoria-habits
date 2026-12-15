import type { Categoria } from '../../db/types';

export const CATEGORIES: { id: Categoria; label: string }[] = [
  { id: 'cuerpo', label: 'Cuerpo' },
  { id: 'mente', label: 'Mente' },
  { id: 'espiritu', label: 'Espíritu' },
  { id: 'trabajo', label: 'Trabajo' },
  { id: 'relaciones', label: 'Relaciones' },
];

export const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.label])) as Record<
  Categoria,
  string
>;

export const HABIT_COLORS = [
  '#C9A227',
  '#E2BD45',
  '#D9822B',
  '#B85C5C',
  '#C56B8A',
  '#8E7CC3',
  '#5B8DB8',
  '#7A9E9F',
  '#6BA368',
  '#A0A0A0',
];

export const UNIT_SUGGESTIONS = ['páginas', 'minutos', 'repeticiones', 'vasos', 'km'];
