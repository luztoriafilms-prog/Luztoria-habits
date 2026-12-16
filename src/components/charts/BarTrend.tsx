import { motion, useInView } from 'framer-motion';
import { useRef } from 'react';
import { formatPercent } from '../../domain/format';

export interface Bar {
  key: string;
  label: string;
  /** 0 a 1, o null si no hay datos */
  value: number | null;
  future?: boolean;
  highlight?: boolean;
  /** Texto al pasar el cursor; si falta, el porcentaje */
  title?: string;
  /** Cantidad escrita sobre la barra (solo con pocas barras) */
  amount?: string;
}

/** Barras verticales que crecen al entrar en pantalla. */
export function BarTrend({ bars, height = 140 }: { bars: Bar[]; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.3 });
  const dense = bars.length > 14;
  // En el mes: 1, 5, 10, 15… y el último solo si no queda pegado al anterior.
  const showLabel = (i: number) =>
    !dense || i === 0 || (i + 1) % 5 === 0 || (i === bars.length - 1 && (i + 1) % 5 >= 3);

  return (
    <div ref={ref} className="bars" style={{ '--h': `${height}px` } as React.CSSProperties}>
      {bars.map((b, i) => (
        <div
          key={b.key}
          className={'bar' + (b.future ? ' is-future' : '') + (b.highlight ? ' is-hl' : '')}
          title={b.title ?? (b.value === null ? b.label : `${b.label}: ${formatPercent(b.value)}`)}
        >
          <div className="bar-track">
            <motion.div
              className="bar-fill"
              initial={{ scaleY: 0 }}
              animate={{ scaleY: inView ? (b.value ?? 0) : 0 }}
              transition={{ duration: 0.9, delay: i * (dense ? 0.012 : 0.05), ease: [0.22, 1, 0.36, 1] }}
            />
            {!dense && b.amount && <span className="bar-amount">{b.amount}</span>}
          </div>
          <span className="bar-label">{showLabel(i) ? b.label : ''}</span>
        </div>
      ))}
    </div>
  );
}
