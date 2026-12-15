import { animate, useInView, useReducedMotion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { formatInt } from '../../domain/format';

interface Props {
  value: number;
  format?: (n: number) => string;
  duration?: number;
}

/** Número que cuenta hacia arriba al aparecer y al cambiar. */
export function CountUp({ value, format = formatInt, duration = 1.2 }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  const from = useRef(reduce ? value : 0);

  useEffect(() => {
    if (!inView && !reduce) return;
    if (reduce) {
      setShown(value);
      from.current = value;
      return;
    }
    const controls = animate(from.current, value, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (n) => {
        from.current = n;
        setShown(n);
      },
    });
    return () => controls.stop();
  }, [value, inView, reduce, duration]);

  return <span ref={ref}>{format(shown)}</span>;
}
