import { motion } from 'framer-motion';
import {
  BookOpen,
  ChartNoAxesColumn,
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
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Logo } from '../components/brand/Logo';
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
  { to: '/vision', label: 'Visión', icon: Compass },
  { to: '/journal', label: 'Journal', icon: NotebookPen },
  { to: '/focus', label: 'Focus', icon: Timer },
  { to: '/finanzas', label: 'Finanzas', icon: Wallet },
  { to: '/revision', label: 'Revisión', icon: NotebookText },
  { to: '/ajustes', label: 'Ajustes', icon: Settings },
];

/** En el celular caben 5; Journal y Focus también se abren desde Hoy. */
const MOBILE: Item[] = [ALL[0], ALL[1], ALL[2], ALL[7], { to: '/mas', label: 'Más', icon: Ellipsis }];
const MORE_PATHS = ['/mas', '/lectura', '/vision', '/journal', '/focus', '/revision', '/ajustes'];

export function AppShell() {
  const { pathname } = useLocation();
  const section = '/' + (pathname.split('/')[1] ?? '');

  return (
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
          key={section === "/journal" ? section : pathname}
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
            to === '/mas' ? MORE_PATHS.includes(section) : to === '/' ? section === '/' : section === to;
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
  );
}

export const MORE_ITEMS = ALL.filter((i) => ['/lectura', '/vision', '/journal', '/focus', '/revision', '/ajustes'].includes(i.to));
