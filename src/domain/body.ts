import type { BodyMeasure, ISODate } from '../db/types';
import { fromISODate } from './dates';

/** Índice de masa corporal: peso / estatura². */
export function bmiOf(weight?: number, heightCm?: number): number | null {
  if (!weight || !heightCm) return null;
  const m = heightCm / 100;
  return Math.round((weight / (m * m)) * 10) / 10;
}

export type Metric = 'weight' | 'fat' | 'muscle' | 'visceral' | 'waist' | 'bmi';

/** Qué es mejorar en cada medida. El peso depende de tu meta, así que no se pinta. */
export const METRICS: { key: Metric; label: string; unit: string; better: 'up' | 'down' | null }[] = [
  { key: 'weight', label: 'Peso', unit: 'kg', better: null },
  { key: 'fat', label: 'Grasa', unit: '%', better: 'down' },
  { key: 'muscle', label: 'Masa muscular', unit: 'kg', better: 'up' },
  { key: 'visceral', label: 'Grasa visceral', unit: '', better: 'down' },
  { key: 'waist', label: 'Cintura', unit: 'cm', better: 'down' },
  { key: 'bmi', label: 'IMC', unit: '', better: 'down' },
];

export const valueOf = (m: BodyMeasure, k: Metric, heightCm?: number): number | null =>
  k === 'bmi' ? (m.bmi ?? bmiOf(m.weight, heightCm)) : (m[k] ?? null);

export interface MetricView {
  key: Metric;
  label: string;
  unit: string;
  now: number;
  /** Contra la medición anterior y contra la primera */
  sinceLast: number | null;
  sinceFirst: number | null;
  /** 'good', 'bad' o 'same' respecto a la primera */
  mood: 'good' | 'bad' | 'same' | 'neutral';
  series: { date: ISODate; value: number }[];
}

/** Lo último de cada medida, cuánto cambió y si eso es bueno. */
export function bodySummary(measures: BodyMeasure[], heightCm?: number): MetricView[] {
  const sorted = [...measures].sort((a, b) => a.date.localeCompare(b.date));
  return METRICS.flatMap(({ key, label, unit, better }) => {
    const series = sorted.flatMap((m) => {
      const v = valueOf(m, key, heightCm);
      return v === null ? [] : [{ date: m.date, value: v }];
    });
    if (!series.length) return [];
    const now = series.at(-1)!.value;
    const sinceLast = series.length > 1 ? round(now - series.at(-2)!.value) : null;
    const sinceFirst = series.length > 1 ? round(now - series[0].value) : null;
    const mood =
      better === null || sinceFirst === null
        ? 'neutral'
        : Math.abs(sinceFirst) < 0.05
          ? 'same'
          : (sinceFirst < 0) === (better === 'down')
            ? 'good'
            : 'bad';
    return [{ key, label, unit, now, sinceLast, sinceFirst, mood, series }];
  });
}

const round = (n: number) => Math.round(n * 10) / 10;

/** Días desde la última medición. */
export const daysSince = (date: ISODate, today: ISODate) =>
  Math.round((fromISODate(today).getTime() - fromISODate(date).getTime()) / 86_400_000);
