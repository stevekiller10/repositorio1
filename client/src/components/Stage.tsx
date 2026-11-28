import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { STAGE_HEIGHT, STAGE_WIDTH } from '@auditas/shared';

const ScaleContext = createContext(1);

/** Escala actual del escenario (necesaria para corregir el arrastre bajo transform). */
export function useStageScale(): number {
  return useContext(ScaleContext);
}

function computeScale(): number {
  return Math.min(window.innerWidth / STAGE_WIDTH, window.innerHeight / STAGE_HEIGHT);
}

/**
 * Escenario de 1280 × 720 escalado con transform: scale() para llenar la ventana
 * manteniendo la proporción, centrado y con el fondo nocturno en las franjas sobrantes.
 */
export function Stage({ children }: { children: ReactNode }) {
  const [scale, setScale] = useState(computeScale);
  useEffect(() => {
    const onResize = () => setScale(computeScale());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const left = (window.innerWidth - STAGE_WIDTH * scale) / 2;
  const top = (window.innerHeight - STAGE_HEIGHT * scale) / 2;

  return (
    <ScaleContext.Provider value={scale}>
      <div className="stage-root">
        <div
          className="stage"
          style={{
            width: STAGE_WIDTH,
            height: STAGE_HEIGHT,
            transform: `scale(${scale})`,
            left,
            top,
          }}
        >
          {children}
        </div>
      </div>
    </ScaleContext.Provider>
  );
}
