import { AnimatePresence, motion } from 'framer-motion';
import { RefreshCw } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';

/**
 * Registra el service worker (lo que hace que la app funcione sin internet) y
 * avisa cuando hay una versión nueva, sin recargar sola en medio de algo.
 */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      // Busca versión nueva al volver a la app y cada hora: en el celular casi nunca se recarga.
      const check = () => void (document.visibilityState === 'visible' && reg.update().catch(() => {}));
      document.addEventListener('visibilitychange', check);
      window.setInterval(check, 60 * 60 * 1000);
    },
  });

  const show = needRefresh || offlineReady;
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="update-toast card"
          role="status"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
        >
          {needRefresh ? (
            <>
              <span>Hay una versión nueva de Luztoria.</span>
              <button className="btn btn-gold btn-sm" onClick={() => void updateServiceWorker(true)}>
                <RefreshCw size={14} /> Actualizar
              </button>
              <button className="nudge-later" onClick={() => setNeedRefresh(false)}>
                Luego
              </button>
            </>
          ) : (
            <>
              <span>Listo: Luztoria ya funciona sin internet.</span>
              <button className="btn btn-ghost btn-sm" onClick={() => setOfflineReady(false)}>
                Entendido
              </button>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
