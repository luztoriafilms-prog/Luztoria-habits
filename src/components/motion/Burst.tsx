import { motion } from 'framer-motion';

const PARTICLES = 10;

/** Pequeño estallido dorado. Se monta con una `key` nueva cada vez que se dispara. */
export function Burst({ color = 'var(--gold)' }: { color?: string }) {
  return (
    <span aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      <motion.span
        style={{
          position: 'absolute',
          inset: -4,
          borderRadius: '50%',
          border: `2px solid ${color}`,
        }}
        initial={{ scale: 0.6, opacity: 0.9 }}
        animate={{ scale: 1.9, opacity: 0 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
      />
      {Array.from({ length: PARTICLES }, (_, i) => {
        const angle = (i / PARTICLES) * Math.PI * 2 + (i % 2) * 0.3;
        const dist = 26 + (i % 3) * 7;
        return (
          <motion.span
            key={i}
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              width: i % 3 === 0 ? 5 : 3.5,
              height: i % 3 === 0 ? 5 : 3.5,
              marginLeft: -2,
              marginTop: -2,
              borderRadius: '50%',
              background: color,
            }}
            initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
            animate={{
              x: Math.cos(angle) * dist,
              y: Math.sin(angle) * dist,
              opacity: 0,
              scale: 0.4,
            }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          />
        );
      })}
    </span>
  );
}
