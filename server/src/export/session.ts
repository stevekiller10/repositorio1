import fs from 'node:fs';
import path from 'node:path';
import type { GameSettings, Report } from '@auditas/shared';
import type { IncidentRecord } from '../game/incidents';
import type { Room } from '../room/Room';
import type { AnswerRecord, Player, Session } from '../room/types';

/** Respaldo JSON de la sesión completa (permite reexportar y restaurar tras una caída). */
export interface SessionBackup {
  version: 1;
  savedAt: number;
  roomId: string;
  matchSeconds: number;
  /** Reglas de la partida (ausente en respaldos anteriores a la configuración). */
  settings?: GameSettings;
  session: Omit<Session, 'players' | 'incidents'> & { incidents: IncidentRecord[] };
  elapsedMs: number;
  remainingMs: number;
  players: (Omit<Player, 'seenEvidenceIds' | 'open'> & { seenEvidenceIds: string[] })[];
  report: Report | null;
}

export function toBackup(room: Room): SessionBackup {
  const s = room.session;
  const now = room.now();
  const { players, incidents, ...rest } = s;
  const remainingMs = room.matchRemainingMs();
  return {
    version: 1,
    savedAt: now,
    roomId: room.cfg.roomId,
    matchSeconds: room.cfg.matchSeconds,
    settings: room.getSettings(),
    session: { ...rest, incidents: incidents.map((i) => ({ ...i })) },
    elapsedMs: s.startedAt !== null ? Math.max(0, room.cfg.matchSeconds * 1000 - remainingMs) : 0,
    remainingMs,
    players: [...players.values()].map(({ seenEvidenceIds, open: _open, ...p }) => ({
      ...p,
      connected: false,
      seenEvidenceIds: [...seenEvidenceIds],
    })),
    report: room.report,
  };
}

/**
 * Restaura una sesión guardada. Una partida en curso queda en PAUSA para que el
 * facilitador la reanude; las tareas abiertas se descartan y todos figuran desconectados
 * hasta que vuelvan con su token.
 */
export function restoreBackup(room: Room, backup: SessionBackup): void {
  const now = room.now();
  if (backup.settings) room.loadSettings(backup.settings);
  const restored: Session = {
    ...backup.session,
    players: new Map<string, Player>(),
  };
  for (const p of backup.players) {
    restored.players.set(p.id, {
      ...p,
      connected: false,
      seenEvidenceIds: new Set(p.seenEvidenceIds),
      answers: p.answers as AnswerRecord[],
      open: null,
    });
  }
  if (restored.state === 'PLAYING' || restored.state === 'PAUSED') {
    restored.state = 'PAUSED';
    restored.pausedAt = now;
    restored.startedAt = now - backup.elapsedMs;
    restored.endsAt = now + backup.remainingMs;
    for (const inc of restored.incidents) {
      // Un incidente que estaba abierto no se puede retomar: se da por fallido.
      if (inc.started && inc.success === null) inc.success = false;
    }
  }
  room.session = restored;
  room.report = backup.report;
}

export function backupPath(dataDir: string, sessionId: string): string {
  return path.join(dataDir, `${sessionId}.json`);
}

/**
 * Igual que writeBackup, pero sin bloquear el servidor mientras escribe el archivo: la foto de la sesión
 * se toma al llamarla y la escritura sigue en segundo plano.
 */
export async function writeBackupAsync(dataDir: string, room: Room): Promise<string> {
  const json = JSON.stringify(toBackup(room));
  const file = backupPath(dataDir, room.session.id);
  const tmp = `${file}.tmp`;
  await fs.promises.mkdir(dataDir, { recursive: true });
  await fs.promises.writeFile(tmp, json, 'utf8');
  await fs.promises.rename(tmp, file);
  return file;
}

export function writeBackup(dataDir: string, room: Room): string {
  fs.mkdirSync(dataDir, { recursive: true });
  const file = backupPath(dataDir, room.session.id);
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(toBackup(room)), 'utf8');
  fs.renameSync(tmp, file);
  return file;
}

/** Último respaldo reciente de una sesión sin terminar, o null. */
export function findRestorable(
  dataDir: string,
  maxAgeMs: number,
  now: number,
): SessionBackup | null {
  if (!fs.existsSync(dataDir)) return null;
  let best: SessionBackup | null = null;
  for (const f of fs.readdirSync(dataDir)) {
    if (!f.endsWith('.json')) continue;
    try {
      const b = JSON.parse(fs.readFileSync(path.join(dataDir, f), 'utf8')) as SessionBackup;
      if (b.version !== 1 || b.session.state === 'ENDED' || b.session.state === 'LOBBY') continue;
      if (now - b.savedAt > maxAgeMs) continue;
      if (!best || b.savedAt > best.savedAt) best = b;
    } catch {
      /* archivo dañado: se ignora */
    }
  }
  return best;
}
