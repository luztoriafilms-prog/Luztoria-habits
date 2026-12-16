import { Plus, Timer, X } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../../db/schema';
import { finishBook } from '../../db/bookActions';
import { clearPending, pendingMinutes } from '../../db/focusActions';
import { removeLog, saveLog } from '../../db/actions';
import type { Book, ReadingSession } from '../../db/types';
import { currentBook, NEAR_END, pageOf, pagesIn, paceOf, perPageText } from '../../domain/reading';
import { formatQty, withUnit } from '../../domain/tracking';
import { HAPTIC, vibrate } from '../../hooks/haptics';
import { BookForm } from '../reading/BookForm';
import { BookBar } from '../reading/Cover';
import { Footer, type FormProps } from './LogFooter';
import { clock, useWorkoutTimer } from './useWorkoutTimer';

const digits = (s: string) => s.replace(/\D/g, '');

/** Qué libro, de qué página a cuál y cuánto duraste. Caben varias lecturas por día. */
export function ReadingForm(props: FormProps) {
  const books = useLiveQuery(() => db.books.toArray(), []);
  // Lo leído con Focus ya trae los minutos: solo faltan las páginas.
  const focused = useLiveQuery(() => pendingMinutes(props.habit.id, props.date), [props.habit.id, props.date]);
  return books && focused !== undefined ? <Form {...props} books={books} focused={focused} /> : null;
}

function Form({ books, focused, ...props }: FormProps & { books: Book[]; focused: number }) {
  const { habit, date, log, logs, onClose } = props;
  const navigate = useNavigate();
  const [bookId, setBookId] = useState(() => props.bookId ?? currentBook(books, logs)?.id ?? '');
  const book = books.find((b) => b.id === bookId);
  const next = book ? Math.min(pageOf(book, logs, date) + 1, book.pages) : 1;
  const [fromEdit, setFrom] = useState<string | null>(null);
  const from = fromEdit ?? String(next);
  const [to, setTo] = useState('');
  const [minutes, setMinutes] = useState(focused ? String(focused) : '');
  const [adding, setAdding] = useState(!books.some((b) => !b.finishedAt));
  const [idea, setIdea] = useState('');
  const [endEdit, setEnd] = useState<boolean | null>(null);
  const [error, setError] = useState('');
  const timer = useWorkoutTimer(habit.id);

  const sessions = log?.reading ?? [];
  const goal = habit.target?.value ?? 1;
  const open = books.filter((b) => !b.finishedAt || b.id === bookId).sort((a, b) => a.createdAt - b.createdAt);
  const draft = { from: Number(from), to: Number(to), minutes: Number(minutes) || undefined };
  const valid = draft.from > 0 && draft.to >= draft.from;
  const pace = valid ? paceOf([{ id: '', bookId, title: '', ...draft }]) : null;

  // En las últimas páginas se ofrece darlo por terminado; al llegar a la última, ya viene marcado.
  const nearEnd = !!book && !book.finishedAt && valid && draft.to <= book.pages && book.pages - draft.to <= NEAR_END;
  const ending = nearEnd && (endEdit ?? draft.to === book.pages);

  const pick = (id: string) => {
    setBookId(id);
    setFrom(null);
    setTo('');
    setEnd(null);
    setError('');
  };
  const store = async (reading: ReadingSession[]) => {
    if (!reading.length) return removeLog(habit.id, date);
    const full = paceOf(reading).pages >= goal;
    await saveLog({ habitId: habit.id, date, level: full ? 'full' : 'minimum', reading, ...(log?.note ? { note: log.note } : {}) });
    vibrate(full ? HAPTIC.complete : HAPTIC.minimum);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!book) return setError('Primero agregá el libro que estás leyendo.');
    if (!draft.from || !draft.to) return setError('Anotá de qué página a qué página leíste.');
    if (draft.to < draft.from) return setError('La página final tiene que ser igual o mayor que la inicial.');
    if (draft.to > book.pages) return setError(`${book.title} tiene ${formatQty(book.pages)} páginas. Revisá la página final.`);
    let min = draft.minutes;
    if (timer.running) min = Math.max(1, Math.round(timer.seconds / 60));
    if (min && min > 1440) return setError('Revisá los minutos: son más de los que tiene un día.');
    if (timer.running) await timer.stop();
    await store([
      ...sessions,
      { id: crypto.randomUUID(), bookId: book.id, title: book.title, from: draft.from, to: draft.to, ...(min ? { minutes: min } : {}), ...(idea.trim() ? { note: idea.trim() } : {}) },
    ]);
    if (focused) await clearPending(habit.id, date);
    if (ending) await finishBook(book.id, date);
    onClose();
    if (ending) navigate(`/lectura/${book.id}`);
  };

  return (
    <form className="log-form" onSubmit={save} noValidate>
      {sessions.length > 0 && (
        <div className="field">
          <span>Este día llevás {withUnit(paceOf(sessions).pages, 'páginas')}</span>
          <ul className="session-list">
            {sessions.map((s) => (
              <li key={s.id}>
                <span>
                  Página {formatQty(s.from)} a {formatQty(s.to)}{' '}
                  <small>
                    {s.title}
                    {s.minutes ? ` · ${formatQty(s.minutes)} min` : ''}
                  </small>
                </span>
                <b>{formatQty(pagesIn(s))} págs.</b>
                <button
                  type="button"
                  aria-label={`Quitar página ${s.from} a ${s.to}`}
                  onClick={() => void store(sessions.filter((x) => x.id !== s.id))}
                >
                  <X size={15} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="field" role="group" aria-label="Libro">
        <span>Libro</span>
        <div className="chips">
          {open.map((b) => (
            <button type="button" key={b.id} className={'chip' + (b.id === bookId ? ' is-on' : '')} aria-pressed={b.id === bookId} onClick={() => pick(b.id)}>
              {b.title}
            </button>
          ))}
          {!adding && (
            <button type="button" className="chip chip-add" onClick={() => setAdding(true)}>
              <Plus size={14} aria-hidden /> Otro libro
            </button>
          )}
        </div>
        {book && <BookBar pages={book.pages} page={pageOf(book, logs)} />}
        {adding && (
          <BookForm
            goal={goal}
            onDone={(id) => {
              setAdding(false);
              pick(id);
            }}
            onCancel={book ? () => setAdding(false) : undefined}
          />
        )}
      </div>

      <fieldset className="field">
        <legend>¿Qué páginas leíste?</legend>
        <div className="page-range">
          <label>
            <small>De la página</small>
            <input inputMode="numeric" value={from} onChange={(e) => setFrom(digits(e.target.value))} onFocus={(e) => e.target.select()} />
          </label>
          <label>
            <small>A la página</small>
            <input
              inputMode="numeric"
              value={to}
              placeholder={book ? String(Math.min(next + goal - 1, book.pages)) : ''}
              onChange={(e) => {
                setTo(digits(e.target.value));
                setError('');
              }}
            />
          </label>
        </div>
      </fieldset>

      <fieldset className="field">
        <legend>¿Cuánto duraste?</legend>
        <div className="duration">
          <label>
            <input inputMode="numeric" value={minutes} onChange={(e) => setMinutes(digits(e.target.value))} placeholder="20" aria-label="Minutos" />
            <span>min</span>
          </label>
          {timer.running ? (
            <button
              type="button"
              className="btn btn-gold"
              onClick={() => {
                setMinutes(String(Math.max(1, Math.round(timer.seconds / 60))));
                void timer.stop();
              }}
            >
              <Timer size={16} aria-hidden /> Terminar · {clock(timer.seconds)}
            </button>
          ) : (
            <button type="button" className="btn" onClick={() => void timer.start()}>
              <Timer size={16} aria-hidden /> Cronómetro
            </button>
          )}
        </div>
        <small>{timer.running ? 'Podés cerrar esto y leer: el tiempo no se pierde.' : focused ? `Ya están puestos los ${withUnit(focused, 'minutos')} que leíste con Focus.` : 'Con el tiempo se calcula tu velocidad.'}</small>
      </fieldset>

      {pace && (
        <p className={'log-verdict' + (paceOf(sessions).pages + pace.pages >= goal ? ' is-full' : '')} role="status">
          {withUnit(pace.pages, 'páginas')}
          {pace.perPage !== null && ` en ${formatQty(pace.minutes)} min: ${perPageText(pace)}`}
        </p>
      )}
      {nearEnd && (
        <label className="switch-row end-check">
          <input type="checkbox" checked={ending} onChange={(e) => setEnd(e.target.checked)} />
          <span>Libro terminado</span>
        </label>
      )}
      <label className="field">
        <span>Una idea para aplicar (opcional)</span>
        <input value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="Lo que querés poner en práctica" maxLength={300} />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <Footer {...props} label={sessions.length ? 'Sumar lectura' : 'Guardar lectura'} />
    </form>
  );
}
