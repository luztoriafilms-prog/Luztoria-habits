import { ImagePlus, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { createBook, updateBook, type BookDraft } from '../../db/bookActions';
import type { Book } from '../../db/types';
import { formatQty, withUnit } from '../../domain/tracking';
import { BookBar, Cover } from './Cover';
import { useReading } from './useReading';
import { pageOf } from '../../domain/reading';
import './reading.css';

const digits = (s: string) => s.replace(/\D/g, '');
const MAX_W = 320;

/** Reduce la foto antes de guardarla: queda en unos 20 a 40 KB. */
async function shrink(file: File): Promise<string> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, MAX_W / img.width, 520 / img.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  return canvas.toDataURL('image/jpeg', 0.8);
}

interface Props {
  book?: Book;
  goal: number;
  onDone: (id: string) => void;
  onCancel?: () => void;
}

/** Agregar o corregir un libro. No es un <form> porque también vive dentro de otros formularios. */
export function BookForm({ book, goal, onDone, onCancel }: Props) {
  const [title, setTitle] = useState(book?.title ?? '');
  const [author, setAuthor] = useState(book?.author ?? '');
  const [pages, setPages] = useState(book ? String(book.pages) : '');
  const [start, setStart] = useState(book?.startPage ? String(book.startPage) : '');
  const [cover, setCover] = useState(book?.cover);
  const [error, setError] = useState('');

  const total = Number(pages);
  const left = Math.max(0, total - Number(start));

  const save = async () => {
    if (!title.trim()) return setError('Escribí el nombre del libro.');
    if (!total) return setError('Anotá cuántas páginas tiene.');
    if (Number(start) >= total) return setError('La página por la que vas tiene que ser menor que el total.');
    const draft: BookDraft = {
      title: title.trim(),
      author: author.trim() || undefined,
      pages: total,
      startPage: Number(start) || undefined,
      cover,
    };
    if (book) await updateBook(book.id, draft);
    onDone(book ? book.id : await createBook(draft));
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement) || e.target.type === 'file') return;
    e.preventDefault();
    void save();
  };

  return (
    <div className="book-form" role="group" aria-label={book ? 'Corregir libro' : 'Libro nuevo'} onKeyDown={onKeyDown}>
      <div className="book-form-top">
        <label className="cover-pick">
          <Cover title={title || 'Portada'} cover={cover} />
          <span>
            <ImagePlus size={14} aria-hidden /> {cover ? 'Cambiar foto' : 'Poner foto'}
          </span>
          <input
            type="file"
            accept="image/*"
            aria-label="Foto de la portada"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) shrink(file).then(setCover, () => setError('No pude abrir esa imagen. Probá con otra foto.'));
            }}
          />
        </label>
        <div className="book-form-fields">
          <label className="field">
            <span>Nombre del libro</span>
            <input value={title} maxLength={100} placeholder="Padre Rico, Padre Pobre" onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="field">
            <span>Autor</span>
            <input value={author} maxLength={80} placeholder="Robert Kiyosaki" onChange={(e) => setAuthor(e.target.value)} />
          </label>
        </div>
      </div>
      <div className="page-range">
        <label className="field">
          <span>Páginas</span>
          <input value={pages} inputMode="numeric" maxLength={5} placeholder="200" onChange={(e) => setPages(digits(e.target.value))} />
        </label>
        <label className="field">
          <span>Ya voy por la</span>
          <input value={start} inputMode="numeric" maxLength={5} placeholder="0" onChange={(e) => setStart(digits(e.target.value))} />
        </label>
      </div>
      {left > 0 && (
        <p className="read-sub">
          A {withUnit(goal, 'páginas')} por día lo terminás en {withUnit(Math.ceil(left / goal), 'días')}.
        </p>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions">
        <button type="button" className="btn btn-gold" onClick={() => void save()}>
          {book ? 'Guardar libro' : 'Agregar libro'}
        </button>
        {onCancel && (
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            Cancelar
          </button>
        )}
      </div>
    </div>
  );
}

/** Dentro de «Editar hábito»: los libros que estás leyendo y el botón para agregar otro. */
export function BooksEditor() {
  const data = useReading();
  const [adding, setAdding] = useState(false);
  if (!data) return null;
  const open = data.books.filter((b) => !b.finishedAt);
  return (
    <div className="list-editor">
      {open.map((b) => (
        <Link key={b.id} to={`/lectura/${b.id}`} className="card book-line">
          <Cover title={b.title} cover={b.cover} small />
          <span>
            <strong>{b.title}</strong>
            <small>{[b.author, `${formatQty(b.pages)} páginas`].filter(Boolean).join(' · ')}</small>
            <BookBar pages={b.pages} page={pageOf(b, data.logs)} />
          </span>
        </Link>
      ))}
      {adding ? (
        <div className="card book-new">
          <BookForm goal={data.goal} onDone={() => setAdding(false)} onCancel={() => setAdding(false)} />
        </div>
      ) : (
        <button type="button" className="btn add-book" onClick={() => setAdding(true)}>
          <Plus size={16} aria-hidden /> Agregar libro
        </button>
      )}
      <small>Todos tus libros están en la sección Lectura.</small>
    </div>
  );
}
