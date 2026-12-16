import { ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Book } from '../../db/types';
import { bookStats, pageOf, paceOf } from '../../domain/reading';
import { formatHours, formatQty, withUnit } from '../../domain/tracking';
import { Sheet } from '../../components/ui/Sheet';
import { useToday } from '../../hooks/useToday';
import { LogSheet } from '../log/LogSheet';
import { BookForm } from './BookForm';
import { BookBar, Cover } from './Cover';
import { useReading } from './useReading';
import '../habits/habits.css';
import './reading.css';

/** La biblioteca: qué estás leyendo, qué sigue y qué leíste cada año. */
export function ReadingPage() {
  const data = useReading();
  const today = useToday();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const [logging, setLogging] = useState(false);
  if (!data) return <div className="page" />;
  const { books, logs, habit, goal } = data;

  const open = books.filter((b) => !b.finishedAt).sort((a, b) => a.createdAt - b.createdAt);
  const started = open.filter((b) => pageOf(b, logs) > 0);
  const waiting = open.filter((b) => pageOf(b, logs) === 0);
  const years = [...new Set([today.slice(0, 4), ...books.filter((b) => b.finishedAt).map((b) => b.finishedAt!.slice(0, 4))])].sort().reverse();

  const now = (b: Book) => {
    const s = bookStats(b, logs, goal, today);
    return (
      <li key={b.id}>
        <Link to={`/lectura/${b.id}`} className="card book-now">
          <Cover title={b.title} cover={b.cover} />
          <span>
            <strong>{b.title}</strong>
            {b.author && <small>{b.author}</small>}
            <BookBar pages={b.pages} page={s.page} />
            <small className="book-left">
              {s.left === 0
                ? 'Llegaste al final. Marcalo como terminado.'
                : `Te faltan ${withUnit(s.left, 'páginas')}: ${withUnit(s.daysLeft, 'días')} de lectura`}
            </small>
          </span>
        </Link>
      </li>
    );
  };

  return (
    <div className="page reading">
      <header className="habits-head">
        <div>
          <p className="eyebrow">Mi biblioteca</p>
          <h1 className="page-title">Lectura</h1>
        </div>
        <button className="btn" onClick={() => setAdding(true)}>
          <Plus size={18} aria-hidden /> Libro
        </button>
      </header>

      {habit && (
        <button className="btn btn-gold read-now" onClick={() => setLogging(true)}>
          Anotar lectura de hoy
        </button>
      )}

      <section>
        <h2 className="section-title">Leyendo</h2>
        {started.length ? (
          <ul className="book-list">{started.map(now)}</ul>
        ) : (
          <p className="muted">{open.length ? 'Todavía no empezaste ninguno.' : 'Agregá el libro que querés leer.'}</p>
        )}
      </section>

      {waiting.length > 0 && (
        <section>
          <h2 className="section-title">Por leer</h2>
          <ul className="book-list">{waiting.map(now)}</ul>
        </section>
      )}

      {years.map((y) => {
        const done = books.filter((b) => b.finishedAt?.startsWith(y)).sort((a, b) => b.finishedAt!.localeCompare(a.finishedAt!));
        const pace = paceOf(logs.filter((l) => l.date.startsWith(y)).flatMap((l) => l.reading ?? []));
        return (
          <section key={y}>
            <div className="today-list-head">
              <h2 className="section-title">Leídos en {y}</h2>
              <span className="year-count">{done.length === 1 ? '1 libro' : `${formatQty(done.length)} libros`}</span>
            </div>
            {pace.pages > 0 && (
              <p className="read-sub">
                {withUnit(pace.pages, 'páginas')}
                {pace.minutes > 0 && ` en ${formatHours(pace.minutes)}`}
              </p>
            )}
            {done.length ? (
              <ul className="shelf">
                {done.map((b) => (
                  <li key={b.id}>
                    <Link to={`/lectura/${b.id}`}>
                      <Cover title={b.title} cover={b.cover} />
                      <span>{b.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">Los libros que terminés van a quedar acá.</p>
            )}
          </section>
        );
      })}

      {habit && (
        <Link to={`/registro/${habit.id}`} className="card book-more">
          Velocidad y días que leés más <ChevronRight size={18} aria-hidden />
        </Link>
      )}

      {adding && (
        <Sheet title="Libro nuevo" onClose={() => setAdding(false)}>
          <BookForm
            goal={goal}
            onDone={(id) => {
              setAdding(false);
              navigate(`/lectura/${id}`);
            }}
          />
        </Sheet>
      )}
      {logging && habit && <LogSheet habit={habit} date={today} onClose={() => setLogging(false)} />}
    </div>
  );
}
