import type { Book, HabitLog, ISODate, ReadingSession, Weekday } from '../db/types';
import { addDays, dateRange, weekday } from './dates';
import { formatQty } from './tracking';

/** Cuántas páginas antes del final se ofrece «Libro terminado». */
export const NEAR_END = 10;

export const pagesIn = (s: Pick<ReadingSession, 'from' | 'to'>) => s.to - s.from + 1;

export interface Pace {
  pages: number;
  minutes: number;
  /** Minutos por página; null si no hay tiempos anotados */
  perPage: number | null;
  /** Páginas por hora */
  perHour: number | null;
}

/** Páginas y tiempo. La velocidad usa solo las lecturas que tienen tiempo anotado. */
export function paceOf(sessions: ReadingSession[]): Pace {
  let pages = 0,
    minutes = 0,
    timed = 0;
  for (const s of sessions) {
    pages += pagesIn(s);
    if (!s.minutes) continue;
    minutes += s.minutes;
    timed += pagesIn(s);
  }
  return { pages, minutes, perPage: timed ? minutes / timed : null, perHour: timed ? (timed / minutes) * 60 : null };
}

export const sessionsBetween = (logs: HabitLog[], from: ISODate, to: ISODate): ReadingSession[] =>
  logs.filter((l) => l.date >= from && l.date <= to).flatMap((l) => l.reading ?? []);

/** Página por la que vas (0 = sin empezar). `until`: solo hasta esa fecha. */
export function pageOf(book: Book, logs: HabitLog[], until?: ISODate): number {
  let max = book.startPage ?? 0;
  for (const l of logs) {
    if (until && l.date > until) continue;
    for (const s of l.reading ?? []) if (s.bookId === book.id && s.to > max) max = s.to;
  }
  return Math.min(max, book.pages);
}

/** El libro que estás leyendo: el último que anotaste, si no está terminado; si no, el siguiente. */
export function currentBook(books: Book[], logs: HabitLog[]): Book | undefined {
  const last = [...logs].sort((a, b) => b.date.localeCompare(a.date)).find((l) => l.reading?.length)?.reading?.at(-1);
  const open = books.filter((b) => !b.finishedAt).sort((a, b) => a.createdAt - b.createdAt);
  return open.find((b) => b.id === last?.bookId) ?? open[0];
}

export type DatedSession = ReadingSession & { date: ISODate };

export interface BookStats extends Pace {
  page: number;
  left: number;
  sessions: DatedSession[];
  /** Días distintos en que se leyó */
  days: number;
  /** Primera lectura */
  startedAt: ISODate | null;
  /** De la primera lectura al final (o a hoy), contando ambos */
  span: number;
  /** Páginas por día de lectura; la meta si todavía no hay datos */
  perDay: number;
  daysLeft: number;
  minutesLeft: number | null;
  /** Lectura en que más y menos tiempo estuviste */
  longest?: DatedSession;
  shortest?: DatedSession;
  fastest?: DatedSession;
  slowest?: DatedSession;
  /** Día con más minutos */
  focusDay?: { date: ISODate; minutes: number; pages: number };
}

export function bookStats(book: Book, logs: HabitLog[], goal: number, today: ISODate): BookStats {
  const sessions = [...logs]
    .sort((a, b) => a.date.localeCompare(b.date))
    .flatMap((l) => (l.reading ?? []).filter((s) => s.bookId === book.id).map((s) => ({ ...s, date: l.date })));
  const pace = paceOf(sessions);
  const page = pageOf(book, logs);
  const dates = [...new Set(sessions.map((s) => s.date))];
  const left = book.finishedAt ? 0 : book.pages - page;
  const perDay = dates.length ? pace.pages / dates.length : Math.max(1, goal);
  const startedAt = dates[0] ?? null;
  const end = book.finishedAt ?? today;

  const timed = sessions.filter((s) => s.minutes);
  const byTime = [...timed].sort((a, b) => b.minutes! - a.minutes!);
  const speed = (s: DatedSession) => s.minutes! / pagesIn(s);
  const bySpeed = [...timed].sort((a, b) => speed(a) - speed(b));
  const several = timed.length > 1;
  const focusDay = dates
    .map((date) => ({ date, ...paceOf(sessions.filter((s) => s.date === date)) }))
    .filter((d) => d.minutes)
    .sort((a, b) => b.minutes - a.minutes)[0];

  return {
    ...pace,
    page,
    left,
    sessions,
    days: dates.length,
    startedAt,
    span: startedAt && startedAt <= end ? dateRange(startedAt, end).length : 0,
    perDay,
    daysLeft: Math.ceil(left / perDay),
    minutesLeft: pace.perPage === null ? null : Math.round(left * pace.perPage),
    ...(several && { longest: byTime[0], shortest: byTime.at(-1), fastest: bySpeed[0], slowest: bySpeed.at(-1) }),
    ...(focusDay && { focusDay: { date: focusDay.date, minutes: focusDay.minutes, pages: focusDay.pages } }),
  };
}

/** Páginas que leíste ese día, sin inventar nada en los días sin páginas anotadas. */
export const dayPages = (l: HabitLog): number => (l.reading ? paceOf(l.reading).pages : (l.value ?? 0));

/**
 * Promedio de páginas por día de la semana. Los días sin leer cuentan como 0;
 * hoy solo cuenta si ya leíste. Null hasta tener una semana completa.
 */
export function pagesByWeekday(logs: HabitLog[], today: ISODate): { day: Weekday; average: number }[] | null {
  const read = new Map(logs.filter((l) => dayPages(l) > 0).map((l) => [l.date, dayPages(l)]));
  const first = [...read.keys()].sort()[0];
  if (!first) return null;
  const days = dateRange(first, read.has(today) ? today : addDays(today, -1));
  if (days.length < 7) return null;
  const sum = new Map<Weekday, { n: number; pages: number }>();
  for (const d of days) {
    const cur = sum.get(weekday(d)) ?? { n: 0, pages: 0 };
    sum.set(weekday(d), { n: cur.n + 1, pages: cur.pages + (read.get(d) ?? 0) });
  }
  return ([1, 2, 3, 4, 5, 6, 7] as Weekday[]).map((day) => ({ day, average: sum.get(day)!.pages / sum.get(day)!.n }));
}

const round1 = (n: number) => Math.round(n * 10) / 10;
export const perPageText = (p: Pace) => (p.perPage === null ? '' : `${formatQty(round1(p.perPage))} min por página`);

/** Invitación en Hoy: "Vivir intencionalmente · seguís en la página 11" */
export function nextReading(books: Book[], logs: HabitLog[]): string {
  const book = currentBook(books, logs);
  if (!book) return 'Agregá tu próximo libro';
  const page = pageOf(book, logs);
  return `${book.title} · ${page >= book.pages ? 'marcalo como terminado' : page ? `seguís en la página ${formatQty(page + 1)}` : 'empezá en la página 1'}`;
}
