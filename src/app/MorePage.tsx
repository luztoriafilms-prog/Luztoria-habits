import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MORE_ITEMS } from './AppShell';

export function MorePage() {
  return (
    <div className="page">
      <h1 className="page-title">Más</h1>
      <div className="card" style={{ marginTop: 24, overflow: 'hidden' }}>
        {MORE_ITEMS.map(({ to, label, icon: I }, i) => (
          <Link
            key={to}
            to={to}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              padding: '18px 18px',
              color: 'var(--text)',
              textDecoration: 'none',
              borderTop: i ? '1px solid var(--line)' : 'none',
            }}
          >
            <I size={20} strokeWidth={1.6} color="var(--gold)" aria-hidden />
            <span style={{ flex: 1, fontWeight: 500 }}>{label}</span>
            <ChevronRight size={18} color="var(--muted)" aria-hidden />
          </Link>
        ))}
      </div>
    </div>
  );
}
