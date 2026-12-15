import type { GoalArea } from '../../db/types';

export const AREAS: { id: GoalArea; label: string; color: string }[] = [
  { id: 'cuerpo', label: 'Cuerpo', color: '#D9822B' },
  { id: 'mente', label: 'Mente', color: '#C9A227' },
  { id: 'espiritu', label: 'Espíritu', color: '#7A9E9F' },
  { id: 'trabajo', label: 'Trabajo', color: '#B85C5C' },
  { id: 'relaciones', label: 'Relaciones', color: '#8E7CC3' },
  { id: 'finanzas', label: 'Finanzas', color: '#6BA368' },
];

export const AREA = Object.fromEntries(AREAS.map((a) => [a.id, a])) as Record<GoalArea, (typeof AREAS)[number]>;
