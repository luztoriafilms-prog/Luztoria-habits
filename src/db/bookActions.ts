import { db } from './schema';
import type { Book, ISODate } from './types';

export type BookDraft = Pick<Book, 'title' | 'author' | 'pages' | 'startPage' | 'cover'>;

export async function createBook(draft: BookDraft): Promise<string> {
  const id = crypto.randomUUID();
  await db.books.add({ ...draft, id, createdAt: Date.now(), updatedAt: Date.now() });
  return id;
}

export async function updateBook(id: string, patch: Partial<Book>): Promise<void> {
  const current = await db.books.get(id);
  if (current) await db.books.put({ ...current, ...patch, id, updatedAt: Date.now() });
}

/** `date` null: vuelve a estar en lectura. */
export async function finishBook(id: string, date: ISODate | null): Promise<void> {
  await updateBook(id, { finishedAt: date ?? undefined });
}

/** Lo que ya se anotó de ese libro sigue en el historial del hábito. */
export async function deleteBook(id: string): Promise<void> {
  await db.transaction('rw', [db.books, db.tombstones], async () => {
    await db.books.delete(id);
    await db.tombstones.put({ id: `books|${id}`, table: 'books', key: id, deletedAt: Date.now() });
  });
}
