import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';
import textUrl from '../../assets/luztoria-text.webp';
import apertureUrl from '../../assets/luztoria-aperture.webp';
import './intro.css';

const KEY = 'luztoria-intro-visto';
const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Entrada de la app: las letras aparecen con un barrido de luz, el diafragma
 * gira y se abre, y el bombillo "se enciende". Una vez por sesión; un toque la salta.
 */
export function Intro() {
  const reduce = useReducedMotion();
  const [show, setShow] = useState(() => !sessionStorage.getItem(KEY));

  useEffect(() => {
    if (!show) return;
    sessionStorage.setItem(KEY, '1');
    const t = window.setTimeout(() => setShow(false), reduce ? 900 : 2600);
    return () => window.clearTimeout(t);
  }, [show, reduce]);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="intro"
          onClick={() => setShow(false)}
          exit={{ opacity: 0, scale: reduce ? 1 : 1.04, filter: reduce ? 'none' : 'blur(6px)' }}
          transition={{ duration: 0.6, ease: EASE }}
          role="presentation"
        >
          <div className="intro-logo" aria-label="Luztoria" role="img">
            {/* Bombillo que se enciende detrás del diafragma */}
            <motion.span
              className="intro-glow"
              initial={{ opacity: 0, scale: 0.4 }}
              animate={{ opacity: [0, 1, 0.55], scale: [0.4, 1.25, 1] }}
              transition={{ delay: reduce ? 0 : 1.15, duration: reduce ? 0.01 : 1.1, ease: 'easeOut' }}
            />

            <motion.img
              src={textUrl}
              alt=""
              className="intro-text"
              draggable={false}
              initial={
                reduce
                  ? { opacity: 0 }
                  : { opacity: 0, clipPath: 'inset(0 100% 0 0)', filter: 'blur(10px)' }
              }
              animate={{ opacity: 1, clipPath: 'inset(0 0% 0 0)', filter: 'blur(0px)' }}
              transition={{ duration: reduce ? 0.4 : 1.1, ease: EASE, delay: 0.15 }}
            />

            <motion.img
              src={apertureUrl}
              alt=""
              className="intro-aperture"
              draggable={false}
              initial={reduce ? { opacity: 0 } : { opacity: 0, rotate: -240, scale: 0.2 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              transition={{ duration: reduce ? 0.4 : 1.4, ease: EASE, delay: reduce ? 0 : 0.45 }}
            />

            {/* Barrido de luz sobre todo el logo */}
            {!reduce && (
              <span className="intro-sweep-wrap">
                <motion.span
                  className="intro-sweep"
                  initial={{ x: '-100%' }}
                  animate={{ x: '100%' }}
                  transition={{ delay: 1.45, duration: 0.95, ease: 'easeInOut' }}
                />
              </span>
            )}
          </div>

          <motion.p
            className="intro-tag"
            initial={{ opacity: 0, letterSpacing: '0.6em' }}
            animate={{ opacity: 1, letterSpacing: '0.32em' }}
            transition={{ delay: reduce ? 0 : 1.5, duration: reduce ? 0.3 : 1, ease: EASE }}
          >
            Hábitos · Journal · Focus · Finanzas
          </motion.p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
