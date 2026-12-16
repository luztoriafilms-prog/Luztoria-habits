import { ArrowDownRight, ArrowUpRight, Check, CircleSlash, Minus, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Habit, ISODate } from '../../db/types';
import { dateRange, formatLongDate, toISODate, weekday } from '../../domain/dates';
import { formatInt, formatPercent } from '../../domain/format';
import { missingOn } from '../../domain/gaps';
import { combinedRate, dayStatus, habitRate, previousSlice, type LogIndex, type Period } from '../../domain/stats';
import { Icon } from '../../components/ui/Icon';
import './board.css';

interface Props {
  habits: Habit[];
  idx: LogIndex;
  period: Period;
  today: ISODate;
}

const NAMES = { full: 'completo', minimum: 'lo mínimo', miss: 'no se hizo' } as const;
const PREV = { semana: 'la semana pasada', mes: 'el mes pasado', año: 'el año pasado' } as const;
const THIS = { semana: 'de la semana', mes: 'del mes', año: 'del año' } as const;
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre'];

/** Color de un porcentaje: verde desde 80, amarillo desde 50, rojo debajo. */
const tone = (rate: number) => (rate >= 0.8 ? 'full' : rate >= 0.5 ? 'minimum' : 'miss');

/** Resultado del periodo en verde, amarillo y rojo, comparado con el anterior. */
export function Result({ habits, idx, period, today }: Props) {
  const r = combinedRate(habits, idx, period.from, period.to, today);
  const prev = previousSlice(period, today);
  const p = combinedRate(habits, idx, prev.from, prev.to, today);
  if (!r.scheduled) return <p className="muted">Todavía no hay nada que medir en este periodo.</p>;
  const parts = [
    { key: 'full', label: 'Completos', n: r.done - r.minimum },
    { key: 'minimum', label: 'Lo mínimo', n: r.minimum },
    { key: 'miss', label: 'No se hicieron', n: r.scheduled - r.done },
  ];
  const delta = Math.round((r.rate - p.rate) * 100);
  const running = today < period.to;
  return (
    <section className="card result" aria-label={`Resultado ${THIS[period.kind]}`}>
      <div className="result-bar" aria-hidden>
        {parts.filter((x) => x.n > 0).map((x) => (
          <span key={x.key} className={'st-' + x.key} style={{ flexGrow: x.n }} />
        ))}
      </div>
      <dl className="result-parts">
        {parts.map((x) => (
          <div key={x.key}>
            <dt>
              <i className={'st-' + x.key} aria-hidden /> {x.label}
            </dt>
            <dd>{formatInt(x.n)}</dd>
          </div>
        ))}
      </dl>
      <p className="result-delta">
        {!p.scheduled ? (
          `Este es tu punto de partida. El próximo periodo ya vas a poder compararte.`
        ) : delta === 0 ? (
          <>Vas igual que {PREV[period.kind]}{running ? ' a esta altura' : ''}.</>
        ) : (
          <>
            {delta > 0 ? <ArrowUpRight size={17} className="up" aria-hidden /> : <ArrowDownRight size={17} className="down" aria-hidden />}
            <b className={delta > 0 ? 'up' : 'down'}>
              {Math.abs(delta)} {Math.abs(delta) === 1 ? 'punto' : 'puntos'} {delta > 0 ? 'arriba' : 'abajo'}
            </b>{' '}
            de {PREV[period.kind]}
            {running ? ' a esta altura' : ''}.
          </>
        )}
      </p>
    </section>
  );
}

/** Cada hábito con sus días en colores. En el año, un cuadro por mes. */
export function Board({ habits, idx, period, today }: Props) {
  const year = Number(period.from.slice(0, 4));
  const days = period.kind === 'año' ? [] : dateRange(period.from, period.to);

  const rows = habits
    .map((h) => ({ h, rate: habitRate(h, idx, period.from, period.to, today) }))
    .filter(({ h, rate }) => !h.archived || rate.scheduled > 0);

  return (
    <>
      <ul className={'board card board-' + (period.kind === 'año' ? 'ano' : period.kind)}>
        {rows.map(({ h, rate }) => (
          <li key={h.id}>
            <Link to={`/registro/${h.id}`} aria-label={`${h.name}, ver historial`}>
              <span className="board-name">
                <span style={{ color: h.color }}>
                  <Icon name={h.icon} size={16} />
                </span>
                {h.name}
              </span>
              <b className={rate.scheduled ? 'tx-' + tone(rate.rate) : ''}>{rate.scheduled ? formatPercent(rate.rate) : '—'}</b>
            </Link>
            <div className="board-cells">
              {period.kind === 'año'
                ? MONTHS.map((m, i) => {
                    const from = toISODate(new Date(year, i, 1));
                    const r = habitRate(h, idx, from, toISODate(new Date(year, i + 1, 0)), today);
                    return (
                      <span
                        key={m}
                        className={'cell ' + (r.scheduled ? 'st-' + tone(r.rate) : 'st-none')}
                        title={`${m}: ${r.scheduled ? formatPercent(r.rate) : 'sin datos'}`}
                      >
                        {m[0].toUpperCase()}
                      </span>
                    );
                  })
                : days.map((d) => {
                    const st = dayStatus(idx, h, d, today);
                    const gap = d <= today && d >= h.createdAt && !h.archived ? missingOn(h, d) : null;
                    const none = gap === 'all' ? 'out' : d === today ? 'today' : 'none';
                    return (
                      <span
                        key={d}
                        className={'cell st-' + (st ?? none) + (gap === 'some' ? ' has-gap' : '')}
                        title={`${formatLongDate(d)}: ${st ? NAMES[st] : gap === 'all' ? 'no tenía' : d === today ? 'pendiente' : 'no tocaba'}${gap === 'some' ? ', faltaba alguna' : ''}`}
                      >
                        {period.kind === 'semana' ? (
                          st === 'full' ? (
                            <Check size={15} strokeWidth={3} aria-label="completo" />
                          ) : st === 'minimum' ? (
                            <Minus size={15} strokeWidth={3} aria-label="lo mínimo" />
                          ) : st === 'miss' ? (
                            <X size={15} strokeWidth={3} aria-label="no se hizo" />
                          ) : gap === 'all' ? (
                            <CircleSlash size={14} aria-label="no tenía" />
                          ) : (
                            'LKMJVSD'[weekday(d) - 1]
                          )
                        ) : null}
                      </span>
                    );
                  })}
            </div>
          </li>
        ))}
      </ul>
      <p className="board-legend">
        <span>
          <i className="st-full" /> {period.kind === 'año' ? '80 % o más' : 'Completo'}
        </span>
        <span>
          <i className="st-minimum" /> {period.kind === 'año' ? '50 a 79 %' : 'Lo mínimo'}
        </span>
        <span>
          <i className="st-miss" /> {period.kind === 'año' ? 'Menos de 50 %' : 'No se hizo'}
        </span>
        {period.kind !== 'año' && (
          <span>
            <i className="st-none" /> No tocaba
          </span>
        )}
        {period.kind !== 'año' && habits.some((h) => h.items?.some((i) => i.gaps?.length)) && (
          <span>
            <i className="st-out" /> No tenía
          </span>
        )}
      </p>
    </>
  );
}

/** En qué estás creciendo, qué está firme y qué hay que mejorar. */
export function Growth({ habits, idx, period, today }: Props) {
  const prev = previousSlice(period, today);
  const data = habits
    .filter((h) => !h.archived)
    .map((h) => {
      const now = habitRate(h, idx, period.from, period.to, today);
      const before = habitRate(h, idx, prev.from, prev.to, today);
      return { h, now, misses: now.scheduled - now.done, delta: before.scheduled ? now.rate - before.rate : null };
    })
    .filter((x) => x.now.scheduled > 0);
  const growing = data.filter((x) => x.delta !== null && x.delta >= 0.1).sort((a, b) => b.delta! - a.delta!);
  const firm = data.filter((x) => x.now.rate >= 0.8 && !growing.includes(x)).sort((a, b) => b.now.rate - a.now.rate);
  const failing = data.filter((x) => x.now.rate < 0.6).sort((a, b) => a.now.rate - b.now.rate);
  if (!growing.length && !firm.length && !failing.length) return null;

  const groups = [
    { key: 'full', title: 'Estás creciendo en', list: growing, text: (x: (typeof data)[0]) => `+${Math.round(x.delta! * 100)} puntos` },
    { key: 'full', title: 'Lo tenés firme', list: firm, text: (x: (typeof data)[0]) => formatPercent(x.now.rate) },
    {
      key: 'miss',
      title: 'Para mejorar',
      list: failing,
      text: (x: (typeof data)[0]) => (x.misses === 1 ? 'faltó 1 vez' : `faltó ${x.misses} veces`),
    },
  ].filter((g) => g.list.length);

  return (
    <section>
      <h2 className="section-title">En qué vas</h2>
      <div className="growth">
        {groups.map((g) => (
          <div key={g.title} className="card">
            <h3>{g.title}</h3>
            <ul>
              {g.list.slice(0, 4).map((x) => (
                <li key={x.h.id}>
                  <Link to={`/registro/${x.h.id}`}>{x.h.name}</Link>
                  <span className={'tx-' + g.key}>{g.text(x)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
