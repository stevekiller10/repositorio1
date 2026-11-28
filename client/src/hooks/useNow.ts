import { useEffect, useState } from 'react';
import { useGame } from '../store/game';

/** Hora actual que se refresca cada `intervalMs` (para cuentas atrás en pantalla). */
export function useNow(intervalMs = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** Milisegundos que quedan de la auditoría (el reloj manda el servidor). */
export function useMatchRemaining(): number {
  const now = useNow();
  const state = useGame((s) => s.state);
  const stateAt = useGame((s) => s.stateAt);
  if (!state) return 0;
  if (state.state === 'PLAYING') return Math.max(0, state.remainingMs - (now - stateAt));
  return state.remainingMs;
}

/** Milisegundos que quedan del incidente activo, o null si no hay. */
export function useIncidentRemaining(): number | null {
  const now = useNow();
  const incident = useGame((s) => s.state?.incident ?? null);
  const stateAt = useGame((s) => s.stateAt);
  const paused = useGame((s) => s.state?.state === 'PAUSED');
  if (!incident) return null;
  return paused ? incident.remainingMs : Math.max(0, incident.remainingMs - (now - stateAt));
}
