import type { BodyMeasure } from '../../db/types';
import { bodySummary, METRICS, type Metric } from '../../domain/body';
import { formatQty } from '../../domain/tracking';
import { Sparkline } from '../../components/charts/Sparkline';

const shortDate = new Intl.DateTimeFormat('es-CR', { day: 'numeric', month: 'short' });
const short = (d: string) => shortDate.format(new Date(`${d}T12:00`));
/** Las que salen aunque todavía no te hayás medido. */
const BASIC: Metric[] = ['weight', 'fat', 'muscle', 'visceral'];

/** Tarjetas de cada medida con su línea. Sin mediciones, el mismo diseño vacío. */
export function BodyCards({ measures, heightCm, only }: { measures: BodyMeasure[]; heightCm?: number; only?: Metric[] }) {
  const body = bodySummary(measures, heightCm).filter((m) => !only || only.includes(m.key));
  const shown = new Set(body.map((m) => m.key));
  const ghosts = METRICS.filter((m) => (only ?? BASIC).includes(m.key) && !shown.has(m.key));
  return (
    <div className="metric-grid">
      {body.map((m) => (
        <div key={m.key} className={`card metric is-${m.mood}`}>
          <small>{m.label}</small>
          <b>
            {formatQty(m.now)}
            {m.unit && <span> {m.unit}</span>}
          </b>
          {m.sinceFirst !== null ? (
            <span className="metric-diff">
              {m.sinceFirst > 0 ? '+' : m.sinceFirst < 0 ? '−' : ''}
              {formatQty(Math.abs(m.sinceFirst))} desde el {short(m.series[0].date)}
            </span>
          ) : (
            <span className="metric-diff">Primera medición</span>
          )}
          <Sparkline values={m.series.map((s) => s.value)} color={m.mood === 'good' ? 'var(--ok)' : m.mood === 'bad' ? 'var(--bad)' : 'var(--gold)'} height={28} />
        </div>
      ))}
      {ghosts.map((m) => (
        <div key={m.key} className="card metric is-empty">
          <small>{m.label}</small>
          <b>
            —{m.unit && <span> {m.unit}</span>}
          </b>
          <span className="metric-diff">Sin medir todavía</span>
          <svg className="spark" viewBox="0 0 100 34" preserveAspectRatio="none" style={{ height: 28 }} aria-hidden>
            <polyline points="2,24 26,20 50,22 74,14 98,12" fill="none" stroke="var(--line-strong)" strokeWidth="2" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
          </svg>
        </div>
      ))}
    </div>
  );
}
