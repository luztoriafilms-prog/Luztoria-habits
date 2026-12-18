import type { ISODate } from '../db/types';
import { addDays, livedDay, toISODate } from './dates';
import { clockOf } from './tracking';

type Slept = { bed: string; wake: string };

/**
 * Cada noche se anota en el día en que te levantás: si te acostás de tarde o de
 * noche (desde mediodía) cuenta para el día siguiente; de madrugada, para ese mismo día.
 */
export function wakeDayOf(at: number): ISODate {
  const d = new Date(at);
  const day = toISODate(d);
  return d.getHours() >= 12 ? addDays(day, 1) : day;
}

/** Hora de acostarse 'HH:MM' de la noche que termina en `wakeDay` -> momento exacto. */
export function bedMoment(wakeDay: ISODate, bed: string): number {
  const day = bed >= '12:00' ? addDays(wakeDay, -1) : wakeDay;
  return new Date(`${day}T${bed}:00`).getTime();
}

/** Momento en que te despertaste, el día `wakeDay`. */
export function wakeMoment(wakeDay: ISODate, wake: string): number {
  return new Date(`${wakeDay}T${wake}:00`).getTime();
}

/** Desde esta hora se puede tocar «Me acuesto», y hasta esta otra de la madrugada. */
export const NIGHT_FROM = 18;
export const NIGHT_UNTIL = 5;
/** Si pasan más horas que esto acostado, se te olvidó marcar que te despertaste. */
const MAX_IN_BED = 20;

export type NightPhase =
  /** Tocó «Me acuesto» y todavía no se despierta */
  | { kind: 'inBed'; wakeDay: ISODate; bed: string }
  /** Se acostó hace demasiado y nunca marcó que se despertó */
  | { kind: 'forgot'; wakeDay: ISODate; bed: string }
  /** De noche: toca acostarse */
  | { kind: 'evening'; wakeDay: ISODate }
  /** De día, ya anotó cómo durmió */
  | { kind: 'done'; wakeDay: ISODate; sleep: Slept }
  /** De día, falta anotar cómo durmió anoche */
  | { kind: 'missing'; wakeDay: ISODate };

/** En qué paso va la noche, según el reloj, el «Me acuesto» guardado y lo ya anotado. */
export function nightPhase(now: Date, start: number | null, sleepOn: (d: ISODate) => Slept | undefined): NightPhase {
  if (start !== null) {
    const wakeDay = wakeDayOf(start);
    const ago = now.getTime() - start;
    if (!sleepOn(wakeDay) && ago > -120_000) {
      const bed = clockOf(new Date(start));
      if (ago < MAX_IN_BED * 3_600_000) return { kind: 'inBed', wakeDay, bed };
      if (wakeDay >= addDays(livedDay(now), -1)) return { kind: 'forgot', wakeDay, bed };
    }
  }
  const h = now.getHours();
  const day = toISODate(now);
  if (h >= NIGHT_FROM || h < NIGHT_UNTIL) return { kind: 'evening', wakeDay: h >= 12 ? addDays(day, 1) : day };
  const sleep = sleepOn(day);
  return sleep ? { kind: 'done', wakeDay: day, sleep } : { kind: 'missing', wakeDay: day };
}

/** Los días a los que se le puede anotar una noche a mano: solo hoy y ayer (y la noche en curso). */
export function nightChoices(now: Date, current?: ISODate): ISODate[] {
  const day = toISODate(now);
  const list = [day, addDays(day, -1)];
  if (current && !list.includes(current)) list.unshift(current);
  return list;
}
