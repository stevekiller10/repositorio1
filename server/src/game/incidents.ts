import { INCIDENT_PLAYERS_NEEDED } from '@auditas/shared';

export interface IncidentRecord {
  id: number;
  startsAtSec: number;
  started: boolean;
  deadline: number | null;
  participants: string[];
  /** Jugadores que ya pidieron la tarea de este evento (solo una por evento). */
  requested: string[];
  success: boolean | null;
}

export function createIncidents(startsSec: readonly number[]): IncidentRecord[] {
  return startsSec.map((startsAtSec, i) => ({
    id: i + 1,
    startsAtSec,
    started: false,
    deadline: null,
    participants: [],
    requested: [],
    success: null,
  }));
}

export function isActive(incident: IncidentRecord): boolean {
  return incident.started && incident.success === null;
}

/** Incidente que debe empezar ahora (el primero pendiente cuyo minuto ya llegó). */
export function incidentToStart(
  incidents: readonly IncidentRecord[],
  elapsedSec: number,
): IncidentRecord | null {
  if (incidents.some(isActive)) return null;
  return incidents.find((i) => !i.started && elapsedSec >= i.startsAtSec) ?? null;
}

export function startIncident(incident: IncidentRecord, now: number, windowMs: number): void {
  incident.started = true;
  incident.deadline = now + windowMs;
}

export function hasExpired(incident: IncidentRecord, now: number): boolean {
  return isActive(incident) && incident.deadline !== null && now > incident.deadline;
}

export type JoinOutcome = 'joined' | 'duplicate' | 'closed';

/** Registra que un jugador completó la tarea dentro de la ventana. */
export function registerParticipation(
  incident: IncidentRecord,
  playerId: string,
  now: number,
  needed = INCIDENT_PLAYERS_NEEDED,
): { outcome: JoinOutcome; resolved: boolean } {
  if (!isActive(incident) || incident.deadline === null || now > incident.deadline) {
    return { outcome: 'closed', resolved: false };
  }
  if (incident.participants.includes(playerId)) return { outcome: 'duplicate', resolved: false };
  incident.participants.push(playerId);
  const resolved = incident.participants.length >= needed;
  if (resolved) incident.success = true;
  return { outcome: 'joined', resolved };
}

export function failIncident(incident: IncidentRecord): void {
  if (incident.success === null) incident.success = false;
}
