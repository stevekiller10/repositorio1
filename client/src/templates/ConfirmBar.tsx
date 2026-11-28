import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { Button } from '../components/ui';
import { es } from '../i18n/es';

interface ConfirmBarProps {
  /** Texto de ayuda de la plantilla. */
  hint: string;
  /** Hay suficiente para confirmar. */
  ready: boolean;
  locked: boolean;
  onConfirm: () => void;
  /** Botones extra (deshacer, reiniciar…). */
  extra?: ReactNode;
}

/** Barra inferior de las plantillas que se responden por partes: ayuda y botón CONFIRMAR (o Enter). */
export function ConfirmBar({ hint, ready, locked, onConfirm, extra }: ConfirmBarProps) {
  const ref = useRef({ ready, locked, onConfirm });
  ref.current = { ready, locked, onConfirm };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.ctrlKey || e.metaKey || e.altKey) return;
      // Si el foco está en un botón, Enter ya lo activa: no se confirma por encima.
      if ((e.target as HTMLElement | null)?.closest('button, input')) return;
      const { ready: ok, locked: lk, onConfirm: confirm } = ref.current;
      if (!ok || lk) return;
      e.preventDefault();
      confirm();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="confirm-bar">
      <p className="drag-hint">{hint}</p>
      <div className="confirm-actions">
        {extra}
        <Button disabled={!ready || locked} onClick={onConfirm}>
          {es.task.confirm}
        </Button>
      </div>
    </div>
  );
}
