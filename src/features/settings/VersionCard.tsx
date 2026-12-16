import { useState } from 'react';

const BUILT = new Intl.DateTimeFormat('es-CR', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(__BUILT_AT__));

/** Qué versión tiene este dispositivo, y un botón para buscar la última. */
export function VersionCard() {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const check = async () => {
    setBusy(true);
    setStatus('Buscando…');
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      await reg?.update();
      setStatus(reg?.waiting || reg?.installing ? 'Hay una versión nueva. Tocá «Actualizar» en el aviso que sale abajo.' : 'Ya tenés la última versión.');
    } catch {
      setStatus('No pude buscar. Revisá que tengás internet.');
    }
    setBusy(false);
  };

  return (
    <section>
      <h2 className="section-title">Versión</h2>
      <div className="card set-card">
        <p>Esta versión: {BUILT}</p>
        <button className="btn btn-ghost" disabled={busy} onClick={() => void check()}>
          Buscar actualización
        </button>
        {status && <p role="status">{status}</p>}
      </div>
    </section>
  );
}
