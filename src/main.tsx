import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
import '@fontsource-variable/inter/wght.css';
import './styles/global.css';
import App from './App';
import { ensureSeeded } from './db/seed';
import { db } from './db/schema';
import { setSetting } from './db/actions';

// Pide al navegador que no borre los datos si falta espacio.
navigator.storage?.persist?.().catch(() => {});

ensureSeeded()
  .then(async () => {
    // Para el primer recordatorio de respaldo
    if (!(await db.settings.get('firstUseAt'))) await setSetting('firstUseAt', Date.now());
  })
  .catch((err) => console.error('No se pudieron cargar los datos iniciales', err))
  .finally(() => {
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  });
