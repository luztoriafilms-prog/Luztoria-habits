import { motion, useInView, useReducedMotion } from 'framer-motion';
import { useRef, type ReactNode } from 'react';

/**
 * Palabra clave que se enciende en dorado cuando llega a la parte media de la
 * pantalla al hacer scroll; un subrayado de luz la recorre (también si ocupa
 * dos líneas).
 */
export function GoldHighlight({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '0px 0px -35% 0px' });
  const reduce = useReducedMotion();
  const on = inView || reduce;

  return (
    <motion.span
      ref={ref}
      style={{
        backgroundImage: 'linear-gradient(90deg, rgba(201,162,39,0.2), #C9A227, rgba(201,162,39,0.2))',
        backgroundRepeat: 'no-repeat',
        backgroundPosition: '0 100%',
        boxDecorationBreak: 'clone',
        WebkitBoxDecorationBreak: 'clone',
        paddingBottom: '0.04em',
      }}
      initial={false}
      animate={{
        color: on ? '#C9A227' : '#EDE8DF',
        backgroundSize: on ? '100% 1.5px' : '0% 1.5px',
      }}
      transition={{ duration: reduce ? 0 : 0.9, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.span>
  );
}
