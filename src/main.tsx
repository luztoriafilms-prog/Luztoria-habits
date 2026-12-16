import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
import '@fontsource-variable/inter/wght.css';
import './styles/global.css';
import App from './App';
import { ensureSeeded, refreshUntouchedSeeds } from './db/seed';
import { db } from './db/schema';
import { addPack } from './db/pack';
import { setSetting } from './db/actions';
import { startSync } from './sync/engine';
import { LockGate } from './lock/LockGate';
import { getPin } from './lock/pin';

// Pide al navegador que no borre los datos si falta espacio.
navigator.storage?.persist?.().catch(() => {});

ensureSeeded()
  .then(async () => {
    await refreshUntouchedSeeds();
    await addPack();
    // Para el primer recordatorio de respaldo
    if (!(await db.settings.get('firstUseAt'))) await setSetting('firstUseAt', Date.now());
  })
  .catch((err) => console.error('No se pudieron cargar los datos iniciales', err))
  .then(() => getPin())
  .catch(() => null)
  .then((pin) => {
    void startSync().catch((err) => console.error('No se pudo iniciar la sincronización', err));
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <LockGate initialLength={pin?.length ?? null}>
          <App />
        </LockGate>
      </StrictMode>,
    );
  });
