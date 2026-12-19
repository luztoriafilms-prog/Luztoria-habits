import { motion } from 'framer-motion';
import {
  BookOpen,
  ChartNoAxesColumn,
  Dumbbell,
  Compass,
  Ellipsis,
  ListChecks,
  NotebookPen,
  NotebookText,
  Settings,
  Sun,
  Timer,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useLayoutEffect } from 'react';
import { NavLink, Outlet, useLocation, useNavigationType } from 'react-router-dom';
import { Logo } from '../components/brand/Logo';
import { DayAlerts } from '../features/day/DayAlerts';
import { TimerProvider } from '../features/focus/useTimer';
import './shell.css';

interface Item {
  to: string;
  label: string;
  icon: LucideIcon;
}

const ALL: Item[] = [
  { to: '/', label: 'Hoy', icon: Sun },
  { to: '/habitos', label: 'Hábitos', icon: ListChecks },
  { to: '/progreso', label: 'Progreso', icon: ChartNoAxesColumn },
  { to: '/lectura', label: 'Lectura', icon: BookOpen },
  { to: '/entreno', label: 'Entrenamiento', icon: Dumbbell },
  { to: '/vision', label: 'Visión', icon: Compass },
  { to: '/journal', label: 'Journal', icon: NotebookPen },
  { to: '/focus', label: 'Focus', icon: Timer },
  { to: '/finanzas', label: 'Finanzas', icon: Wallet },
  { to: '/revision', label: 'Revisión', icon: NotebookText },
  { to: '/ajustes', label: 'Ajustes', icon: Settings },
];

/** En el celular caben 7 con «Más», que lleva todo lo demás. Focus también se abre desde Hoy. */
const BASE = ['/', '/journal', '/lectura', '/entreno', '/progreso', '/finanzas'];
/** Nombres cortos para que quepan 7 en la barra. */
const SHORT: Record<string, string> = { '/entreno': 'Entreno' };
const MOBILE: Item[] = [...BASE.map((to) => ({ ...ALL.find((i) => i.to === to)!, label: SHORT[to] ?? ALL.find((i) => i.to === to)!.label })), { to: '/mas', label: 'Más', icon: Ellipsis }];
export const MORE_ITEMS = ALL.filter((i) => !BASE.includes(i.to));

/** Dónde quedó cada pantalla, para volver al mismo lugar. */
const places = new Map<string, number>();

export function AppShell() {
  const { pathname } = useLocation();
  const section = '/' + (pathname.split('/')[1] ?? '');

  const page = section === '/journal' ? section : pathname;
  const how = useNavigationType();

  // Cada pantalla abre desde arriba. Al volver atrás, queda donde estabas.
  useLayoutEffect(() => {
    const target = how === 'POP' ? (places.get(page) ?? 0) : 0;
    window.scrollTo(0, target);
    // Los datos tardan un instante en aparecer: se insiste hasta que la página tenga el alto.
    let tries = 0;
    const retry = window.setInterval(() => {
      if (++tries > 12 || Math.abs(window.scrollY - target) < 2) window.clearInterval(retry);
      else window.scrollTo(0, target);
    }, 40);
    const stop = () => window.clearInterval(retry);
    const save = () => places.set(page, window.scrollY);
    window.addEventListener('scroll', save, { passive: true });
    window.addEventListener('touchstart', stop, { passive: true });
    window.addEventListener('wheel', stop, { passive: true });
    return () => {
      stop();
      window.removeEventListener('scroll', save);
      window.removeEventListener('touchstart', stop);
      window.removeEventListener('wheel', stop);
    };
    // Solo al cambiar de pantalla, no al abrir una hoja encima.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  return (
    <TimerProvider>
    <DayAlerts />
    <div className="shell">
      <aside className="side-nav" aria-label="Navegación principal">
        <div className="brand">
          <Logo height={34} />
        </div>
        <nav>
          {ALL.map(({ to, label, icon: I }) => (
            <NavLink key={to} to={to} end={to === '/'} className="side-link">
              <I size={19} strokeWidth={1.6} aria-hidden />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>

      <main className="main">
        {/* Solo animación de entrada: una salida con <Outlet> puede quedar trabada a medio camino. */}
        <motion.div
          key={page}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        >
          <Outlet />
        </motion.div>
      </main>

      <nav className="bottom-nav" aria-label="Navegación principal">
        {MOBILE.map(({ to, label, icon: I }) => {
          const active =
            to === '/mas' ? section === '/mas' || MORE_ITEMS.some((i) => i.to === section) : to === '/' ? section === '/' : section === to;
          return (
            <NavLink key={to} to={to} className={'bottom-link' + (active ? ' is-active' : '')}>
              {active && (
                <motion.span
                  layoutId="nav-glow"
                  className="bottom-glow"
                  transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                />
              )}
              <I size={21} strokeWidth={1.6} aria-hidden />
              <span>{label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
    </TimerProvider>
  );
}
