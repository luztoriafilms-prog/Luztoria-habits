import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import './sheet.css';

interface Props {
  title: string;
  eyebrow?: string;
  onClose: () => void;
  children: React.ReactNode;
}

/**
 * Hoja que sube desde abajo (centrada en computadora). Usa <dialog> nativo:
 * atrapa el foco y se cierra con Esc o con «atrás» en Android.
 */
export function Sheet({ title, eyebrow, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="sheet-body">
        <header className="sheet-head">
          <div>
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            <h2>{title}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
