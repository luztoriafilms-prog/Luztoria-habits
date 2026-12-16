import { formatQty } from '../../domain/tracking';
import './reading.css';

const TONES = ['#5a4a1c', '#3d4a3a', '#53332d', '#2f4450', '#4a3550', '#4f4233'];

/** La foto de la portada, o una portada tipográfica con el título. */
export function Cover({ title, cover, small }: { title: string; cover?: string; small?: boolean }) {
  const cls = 'cover' + (small ? ' is-small' : '');
  if (cover) return <img className={cls} src={cover} alt={`Portada de ${title}`} />;
  const tone = TONES[[...title].reduce((a, ch) => a + ch.charCodeAt(0), 0) % TONES.length];
  return (
    <span className={cls} style={{ background: tone }} aria-hidden>
      <span>{title}</span>
    </span>
  );
}

export function BookBar({ pages, page, done }: { pages: number; page: number; done?: boolean }) {
  const pct = done ? 100 : Math.min(100, (page / pages) * 100);
  return (
    <span className={'book-bar' + (done ? ' is-done' : '')}>
      <span className="book-track" aria-hidden>
        <span style={{ width: `${pct}%` }} />
      </span>
      <small>{done ? 'Terminado' : `Página ${formatQty(page)} de ${formatQty(pages)} · ${Math.floor(pct)} %`}</small>
    </span>
  );
}
