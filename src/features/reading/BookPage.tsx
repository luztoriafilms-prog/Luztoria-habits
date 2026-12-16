import { ArrowLeft, BookCheck, PenLine, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { deleteBook, finishBook } from '../../db/bookActions';
import { addDays, formatLongDate } from '../../domain/dates';
import { bookStats, NEAR_END, pagesIn, paceOf, perPageText, type DatedSession } from '../../domain/reading';
import { formatHours, formatQty, withUnit } from '../../domain/tracking';
import { Sheet } from '../../components/ui/Sheet';
import { HAPTIC, vibrate } from '../../hooks/haptics';
import { useToday } from '../../hooks/useToday';
import { LogSheet } from '../log/LogSheet';
import { BookForm } from './BookForm';
import { BookBar, Cover } from './Cover';
import { useReading } from './useReading';
import '../habits/habits.css';
import './reading.css';

const range = (s: DatedSession) => `Páginas ${formatQty(s.from)} a ${formatQty(s.to)}`;

/** Un libro: cuánto falta, cuánto duraste y en qué partes fuiste más rápido o más lento. */
export function BookPage() {
  const { id } = useParams();
  const data = useReading();
  const today = useToday();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [logging, setLogging] = useState(false);
  if (!data) return <div className="page" />;
  const book = data.books.find((b) => b.id === id);
  if (!book)
    return (
      <div className="page">
        <p className="muted">
          Ese libro no está en tu lista. <Link to="/lectura">Volver a Lectura</Link>
        </p>
      </div>
    );

  const s = bookStats(book, data.logs, data.goal, today);
  const done = !!book.finishedAt;
  const readToday = s.sessions.some((x) => x.date === today);
  const marks = [
    { label: 'La lectura más larga', s: s.longest },
    { label: 'La lectura más corta', s: s.shortest },
    { label: 'Donde fuiste más rápido', s: s.fastest, speed: true },
    { label: 'Donde fuiste más lento', s: s.slowest, speed: true },
  ].filter((m): m is { label: string; s: DatedSession; speed?: boolean } => !!m.s);

  return (
    <div className="page reading">
      <Link to="/lectura" className="back-link">
        <ArrowLeft size={16} aria-hidden /> Lectura
      </Link>
      <header className="book-head">
        <Cover title={book.title} cover={book.cover} />
        <div>
          <h1 className="page-title">{book.title}</h1>
          {book.author && <p className="muted">{book.author}</p>}
          <BookBar pages={book.pages} page={s.page} done={done} />
        </div>
      </header>

      {!done && (
        <div className="card book-eta">
          {s.left > 0 ? (
            <>
              <p>
                Te faltan <b>{withUnit(s.left, 'páginas')}</b>: {withUnit(s.daysLeft, 'días')} de lectura
                {s.minutesLeft !== null && `, unos ${formatHours(s.minutesLeft)} más`}.
              </p>
              <small>
                {s.days ? `Al ritmo que llevás, ${withUnit(Math.round(s.perDay), 'páginas')} por día.` : `A ${withUnit(data.goal, 'páginas')} por día.`} Si leés todos los días, lo
                terminás el {formatLongDate(addDays(today, readToday ? s.daysLeft : s.daysLeft - 1))}.
              </small>
            </>
          ) : (
            <p>Llegaste a la última página.</p>
          )}
          {s.left <= NEAR_END && (
            <button
              className="btn btn-gold"
              onClick={() => {
                void finishBook(book.id, today);
                vibrate(HAPTIC.complete);
              }}
            >
              <BookCheck size={17} aria-hidden /> Libro terminado
            </button>
          )}
          {data.habit && s.left > 0 && (
            <button className={'btn' + (s.left > NEAR_END ? ' btn-gold' : '')} onClick={() => setLogging(true)}>
              <PenLine size={16} aria-hidden /> Anotar lectura
            </button>
          )}
        </div>
      )}

      {done && (
        <div className="card book-eta is-done">
          <p>
            Lo terminaste el <b>
              {formatLongDate(book.finishedAt!)} de {book.finishedAt!.slice(0, 4)}
            </b>.
          </p>
          {s.span > 0 && (
            <small>
              Duraste {withUnit(s.span, 'días')} de principio a fin y leíste en {withUnit(s.days, 'días')}.
            </small>
          )}
        </div>
      )}

      {s.sessions.length > 0 && (
        <>
          <section>
            <h2 className="section-title">Tu historial</h2>
            <dl className="card book-facts">
              <div>
                <dt>Tiempo leyendo</dt>
                <dd>{s.minutes ? formatHours(s.minutes) : 'Sin anotar'}</dd>
              </div>
              <div>
                <dt>Velocidad</dt>
                <dd>{s.perHour ? `${formatQty(Math.round(s.perHour))} págs. por hora` : 'Sin anotar'}</dd>
              </div>
              <div>
                <dt>Días que leíste</dt>
                <dd>{formatQty(s.days)}</dd>
              </div>
              <div>
                <dt>Promedio por día</dt>
                <dd>{withUnit(Math.round(s.perDay), 'páginas')}</dd>
              </div>
            </dl>
          </section>

          {(s.focusDay || marks.length > 0) && (
            <section>
              <h2 className="section-title">Dónde te enfocaste más</h2>
              <ul className="card book-marks">
                {s.focusDay && (
                  <li>
                    <span>
                      Tu día de más enfoque
                      <small>{formatLongDate(s.focusDay.date)}</small>
                    </span>
                    <b>
                      {formatHours(s.focusDay.minutes)}
                      <small>{withUnit(s.focusDay.pages, 'páginas')}</small>
                    </b>
                  </li>
                )}
                {marks.map((m) => (
                  <li key={m.label}>
                    <span>
                      {m.label}
                      <small>
                        {range(m.s)} · {formatLongDate(m.s.date)}
                      </small>
                    </span>
                    <b>{m.speed ? perPageText(paceOf([m.s])) : formatHours(m.s.minutes!)}</b>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h2 className="section-title">Lectura por lectura</h2>
            <ul className="card book-marks">
              {[...s.sessions].reverse().map((x) => (
                <li key={x.id}>
                  <span>
                    {range(x)}
                    <small>{formatLongDate(x.date)}</small>
                    {x.note && <em>“{x.note}”</em>}
                  </span>
                  <b>
                    {withUnit(pagesIn(x), 'páginas')}
                    {x.minutes && <small>{formatHours(x.minutes)}</small>}
                  </b>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      <div className="form-actions book-actions">
        <button className="btn" onClick={() => setEditing(true)}>
          <Pencil size={15} aria-hidden /> Corregir datos o foto
        </button>
        {done && (
          <button className="btn btn-ghost" onClick={() => void finishBook(book.id, null)}>
            Seguir leyéndolo
          </button>
        )}
        <button
          className="btn btn-ghost"
          onClick={async () => {
            if (!confirm(`¿Quitar «${book.title}» de tu biblioteca? Las páginas que ya anotaste siguen contando en tu progreso.`)) return;
            navigate('/lectura', { replace: true });
            await deleteBook(book.id);
          }}
        >
          <Trash2 size={15} aria-hidden /> Quitar
        </button>
      </div>

      {editing && (
        <Sheet title="Corregir libro" onClose={() => setEditing(false)}>
          <BookForm book={book} goal={data.goal} onDone={() => setEditing(false)} />
        </Sheet>
      )}
      {logging && data.habit && <LogSheet habit={data.habit} date={today} bookId={book.id} onClose={() => setLogging(false)} />}
    </div>
  );
}
