import { motion, useInView, useReducedMotion } from 'framer-motion';
import { useId, useRef, type ReactNode } from 'react';

interface Props {
  /** 0 a 1 */
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  trackColor?: string;
  children?: ReactNode;
  label?: string;
}

/** Anillo que se llena al entrar en pantalla y sigue los cambios de valor. */
export function ProgressRing({
  value,
  size = 220,
  stroke = 10,
  color = 'var(--gold)',
  trackColor = 'rgba(237,232,223,0.07)',
  children,
  label,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.4 });
  const reduce = useReducedMotion();
  const gradId = useId();
  const r = (size - stroke) / 2;
  const v = Math.max(0, Math.min(1, value));
  const target = inView || reduce ? v : 0;

  return (
    <div
      ref={ref}
      role="img"
      aria-label={label ?? `${Math.round(v * 100)} %`}
      style={{ position: 'relative', width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.75} />
            <stop offset="100%" stopColor={color} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={trackColor} strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          initial={{ pathLength: reduce ? v : 0 }}
          animate={{ pathLength: target, opacity: target > 0 ? 1 : 0 }}
          transition={{ duration: reduce ? 0 : 1.4, ease: [0.22, 1, 0.36, 1] }}
          style={{ filter: target > 0 ? `drop-shadow(0 0 ${stroke}px rgba(201,162,39,0.25))` : 'none' }}
        />
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'grid',
          placeItems: 'center',
          textAlign: 'center',
        }}
      >
        {children}
      </div>
    </div>
  );
}
