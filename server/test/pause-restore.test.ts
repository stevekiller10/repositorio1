import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { loadContent } from '../src/content/loader';
import type { Content } from '../src/content/loader';
import { findRestorable, restoreBackup, toBackup, writeBackup } from '../src/export/session';
import { Room, defaultRoomConfig } from '../src/room/Room';

const contentDir = path.resolve(__dirname, '..', '..', 'content');
let content: Content;
const tmpDirs: string[] = [];

beforeAll(() => {
  content = loadContent(contentDir).content!;
});
afterEach(() => {
  while (tmpDirs.length) fs.rmSync(tmpDirs.pop()!, { recursive: true, force: true });
});

function makeRoom() {
  let t = 5_000_000;
  const room = new Room(content, defaultRoomConfig({ now: () => t }));
  return { room, advance: (ms: number) => (t += ms), clock: () => t };
}

function joinAndStart(room: Room, n = 3): string[] {
  const ids = Array.from({ length: n }, (_, i) => {
    const res = room.join(`Jugador ${i + 1}`);
    if (!res.ok) throw new Error(res.error.message);
    return res.data.id;
  });
  room.facilitatorAction('tutorial');
  room.facilitatorAction('start');
  return ids;
}

describe('pausa', () => {
  it('congela el tiempo restante de una tarea abierta y del incidente', () => {
    const { room, advance } = makeRoom();
    const ids = joinAndStart(room);
    room.enterDepartment(ids[0]!, 'seguridad');

    advance(360_000);
    room.tick();
    expect(room.publicState().incident).not.toBeNull();
    const req = room.taskRequest(ids[0]!, 'seg-01-gafetes-autoridad');
    // Mientras hay un incidente activo, el jugador puede pedir tareas normales.
    expect(req.ok).toBe(true);
    if (!req.ok) return;

    advance(10_000);
    room.facilitatorAction('pause');
    const incidentAtPause = room.publicState().incident!.remainingMs;
    const taskAtPause = room.openInstance(ids[0]!)!.remainingMs;

    advance(5 * 60_000);
    room.tick();
    expect(room.publicState().incident!.remainingMs).toBe(incidentAtPause);
    expect(room.openInstance(ids[0]!)!.remainingMs).toBe(taskAtPause);
    // Pausada, la partida no expira incidentes ni cierra tareas.
    expect(room.session.state).toBe('PAUSED');

    room.facilitatorAction('resume');
    expect(room.publicState().incident!.remainingMs).toBe(incidentAtPause);
    expect(room.openInstance(ids[0]!)!.remainingMs).toBe(taskAtPause);
    advance(1_000);
    expect(room.openInstance(ids[0]!)!.remainingMs).toBe(taskAtPause - 1_000);
  });
});

describe('respaldo y restauración', () => {
  it('restaura jugadores, puntos y reloj; la partida queda en pausa', () => {
    const a = makeRoom();
    const ids = joinAndStart(a.room, 2);
    a.room.enterDepartment(ids[0]!, 'seguridad');
    const req = a.room.taskRequest(ids[0]!, 'seg-01-gafetes-autoridad');
    if (!req.ok) throw new Error(req.error.code);
    const task = content.taskById.get(req.data.taskId)!;
    a.advance(8_000);
    a.room.taskSubmit(ids[0]!, {
      instanceId: req.data.instanceId,
      answers: req.data.evidences.map((e) => ({
        evidenceId: e.id,
        given: task.evidences.find((x) => x.id === e.id)!.answer,
      })),
    });
    a.advance(60_000);

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'auditas-restore-'));
    tmpDirs.push(dir);
    const savedPlayers = a.room.session.players.get(ids[0]!)!;
    const remainingAtSave = a.room.matchRemainingMs();
    writeBackup(dir, a.room);

    // "Servidor nuevo" mucho después de la caída
    const b = makeRoom();
    b.advance(30 * 60_000);
    const backup = findRestorable(dir, 2 * 60 * 60 * 1000, b.clock());
    expect(backup).not.toBeNull();
    restoreBackup(b.room, backup!);

    expect(b.room.session.id).toBe(a.room.session.id);
    expect(b.room.session.state).toBe('PAUSED');
    const restored = b.room.findByToken(savedPlayers.token)!;
    expect(restored.id).toBe(savedPlayers.id);
    expect(restored.points).toBe(savedPlayers.points);
    expect(restored.tasksCompleted).toBe(1);
    expect(restored.connected).toBe(false);
    expect(restored.seenEvidenceIds.size).toBe(savedPlayers.seenEvidenceIds.size);
    expect(b.room.session.completed.seguridad).toBe(1);
    // Las no conformidades y la cadena de tareas hechas también se restauran.
    expect(restored.answers[0]?.nc).toBe('none');
    expect(b.room.cardsFor(restored.id, 'seguridad')[0]?.status).toBe('done');
    // El tiempo caído no se descuenta de la auditoría
    expect(b.room.matchRemainingMs()).toBe(remainingAtSave);

    // Al reanudar, el reloj sigue desde donde estaba
    expect(b.room.facilitatorAction('resume').ok).toBe(true);
    b.advance(1_000);
    expect(b.room.matchRemainingMs()).toBe(remainingAtSave - 1_000);
  });

  it('no restaura sesiones terminadas, viejas ni de la sala de espera', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'auditas-restore-'));
    tmpDirs.push(dir);

    const lobby = makeRoom();
    lobby.room.join('Solo en sala');
    writeBackup(dir, lobby.room);
    expect(findRestorable(dir, 60_000, lobby.clock())).toBeNull();

    const ended = makeRoom();
    joinAndStart(ended.room);
    ended.room.facilitatorAction('end');
    writeBackup(dir, ended.room);
    expect(findRestorable(dir, 60_000, ended.clock())).toBeNull();

    const old = makeRoom();
    joinAndStart(old.room);
    const file = writeBackup(dir, old.room);
    expect(findRestorable(dir, 60_000, old.clock() + 3_600_000)).toBeNull();
    expect(findRestorable(dir, 2 * 3_600_000, old.clock() + 3_600_000)).not.toBeNull();
    fs.rmSync(file);
  });

  it('el respaldo no guarda tareas abiertas ni respuestas pendientes', () => {
    const { room } = makeRoom();
    const ids = joinAndStart(room);
    room.enterDepartment(ids[0]!, 'seguridad');
    room.taskRequest(ids[0]!, 'seg-01-gafetes-autoridad');
    const json = JSON.stringify(toBackup(room));
    expect(json).not.toMatch(/"open"/);
  });
});
