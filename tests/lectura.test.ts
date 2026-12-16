import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Book, HabitLog, ReadingSession } from '../src/db/types';
import { db, TABLES } from '../src/db/schema';
import { addPack } from '../src/db/pack';
import { ensureSeeded } from '../src/db/seed';
import { updateHabit } from '../src/db/actions';
import { deleteBook, finishBook } from '../src/db/bookActions';
import { livedDay, today } from '../src/domain/dates';
import { bookStats, currentBook, pageOf, pagesByWeekday, paceOf } from '../src/domain/reading';

const book = (x: Partial<Book> = {}): Book => ({ id: 'b', title: 'B', pages: 200, createdAt: 0, updatedAt: 0, ...x });
let n = 0;
const s = (from: number, to: number, minutes?: number, bookId = 'b'): ReadingSession => ({ id: String(n++), bookId, title: 'B', from, to, minutes });
const log = (date: string, ...reading: ReadingSession[]): HabitLog => ({ habitId: 'h', date, level: 'full', reading, updatedAt: 1 });

describe('lectura', () => {
  it('la velocidad ignora lo que no tiene tiempo', () => {
    expect(paceOf([s(1, 10, 20), s(11, 20)])).toEqual({ pages: 20, minutes: 20, perPage: 2, perHour: 30 });
    expect(paceOf([s(1, 5)]).perHour).toBeNull();
  });
  it('sabe por dónde vas y cuánto falta', () => {
    const b = book({ startPage: 50 });
    expect(bookStats(b, [], 10, '2026-12-16')).toMatchObject({ page: 50, left: 150, daysLeft: 15, minutesLeft: null, span: 0 });
    const logs = [log('2026-12-14', s(51, 70, 40)), log('2026-12-16', s(71, 80, 10), s(81, 90, 30))];
    const r = bookStats(b, logs, 10, '2026-12-16');
    expect(r).toMatchObject({ page: 90, left: 110, days: 2, perDay: 20, daysLeft: 6, minutesLeft: 220, span: 3, startedAt: '2026-12-14' });
    expect([r.longest?.from, r.shortest?.from, r.fastest?.from, r.slowest?.from]).toEqual([51, 71, 71, 81]);
    expect(r.focusDay?.minutes).toBe(40);
    expect(pageOf(b, logs, '2026-12-14')).toBe(70);
  });
  it('terminado: no falta nada y el siguiente libro pasa al frente', () => {
    const logs = [log('2026-12-14', s(1, 195, 60))];
    const done = book({ finishedAt: '2026-12-15' });
    expect(bookStats(done, logs, 10, '2026-12-30')).toMatchObject({ left: 0, daysLeft: 0, span: 2 });
    expect(currentBook([done, book({ id: 'c', createdAt: 5 })], logs)?.id).toBe('c');
  });
  it('promedio por día de la semana, con los días sin leer en cero', () => {
    const logs = [log('2026-12-07', s(1, 10)), log('2026-12-14', s(11, 30))];
    const w = pagesByWeekday(logs, '2026-12-15')!;
    expect(w[0].average).toBe(15);
    expect(w[1].average).toBe(0);
    expect(pagesByWeekday([logs[1]], '2026-12-16')).toBeNull();
  });
});

describe('cierre del día a las 3 a. m.', () => {
  it('lo de la madrugada es de la noche anterior; la fecha real no cambia', () => {
    expect(livedDay(new Date(2026, 11, 16, 0, 30))).toBe('2026-12-15');
    expect(livedDay(new Date(2026, 11, 16, 2, 59))).toBe('2026-12-15');
    expect(livedDay(new Date(2026, 11, 16, 3, 0))).toBe('2026-12-16');
    expect(livedDay(new Date(2027, 0, 1, 1, 0))).toBe('2026-12-31');
    expect(today(new Date(2026, 11, 16, 0, 30))).toBe('2026-12-16');
  });
});

describe('pasar Leer a libros', () => {
  beforeEach(async () => {
    for (const t of TABLES) await db.table(t).clear();
    await ensureSeeded();
    await addPack();
  });
  it('agrega el primer libro y cambia el hábito una sola vez', async () => {
    expect(await db.books.get('vivir-intencionalmente')).toMatchObject({ pages: 276 });
    const h = (await db.habits.get('ejemplo-leer'))!;
    expect(h.tracking).toBe('reading');
    const { id, order, archived, createdAt, updatedAt, readingReady, ...draft } = h;
    await updateHabit(id, { ...draft, tracking: 'simple' });
    await addPack();
    expect((await db.habits.get('ejemplo-leer'))?.tracking).toBe('simple');
    void [order, archived, createdAt, updatedAt, readingReady];
  });
  it('un libro quitado no vuelve, y terminar se puede deshacer', async () => {
    await finishBook('vivir-intencionalmente', '2026-12-16');
    expect((await db.books.get('vivir-intencionalmente'))?.finishedAt).toBe('2026-12-16');
    await finishBook('vivir-intencionalmente', null);
    expect((await db.books.get('vivir-intencionalmente'))?.finishedAt).toBeUndefined();
    await deleteBook('vivir-intencionalmente');
    await addPack();
    expect(await db.books.count()).toBe(0);
  });
});
