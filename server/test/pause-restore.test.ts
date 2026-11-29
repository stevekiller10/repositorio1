import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { loadContent } from '../src/content/loader';
import type { Content } from '../src/content/loader';
import {
  clearBackups,
  findRestorableAll,
  restoreBackup,
  toBackup,
  writeBackup,
} from '../src/export/session';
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
  const room = new Room(content, defaultRoomConfig({ now: () => t, maxPlayers: 1 }));
  return { room, advance: (ms: number) => (t += ms), clock: () => t };
}

/** Entra, hace la práctica y empieza la auditoría. */
function startAudit(room: Room, name = 'Ana'): string {
  const res = room.join(name);
  if (!res.ok) throw new Error(res.error.message);
  room.facilitatorAction('tutorial');
  const req = room.practiceRequest(res.data.id);
  if (!req.ok) throw new Error(req.error.code);
  room.practiceSubmit(res.data.id, { instanceId: req.data.instanceId, answers: [] });
  room.facilitatorAction('start');
  return res.data.id;
}

function tmp(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'auditas-restore-'));
  tmpDirs.push(dir);
  return dir;
}

describe('pausa', () => {
  it('congela el tiempo restante de una tarea abierta y del incidente', () => {
    const { room, advance } = makeRoom();
    const id = startAudit(room);
    room.enterDepartment(id, 'seguridad');

    advance(900_000);
    room.tick();
    expect(room.publicState().incident).not.toBeNull();
    const req = room.taskRequest(id, 'seg-01-gafetes-autoridad');
    expect(req.ok).toBe(true);
    if (!req.ok) return;

    advance(10_000);
    room.facilitatorAction('pause');
    const incidentAtPause = room.publicState().incident!.remainingMs;
    const taskAtPause = room.openInstance(id)!.remainingMs;

    advance(5 * 60_000);
    room.tick();
    expect(room.publicState().incident!.remainingMs).toBe(incidentAtPause);
    expect(room.openInstance(id)!.remainingMs).toBe(taskAtPause);
    expect(room.session.state).toBe('PAUSED');

    room.facilitatorAction('resume');
    expect(room.publicState().incident!.remainingMs).toBe(incidentAtPause);
    advance(1_000);
    expect(room.openInstance(id)!.remainingMs).toBe(taskAtPause - 1_000);
  });
});

describe('respaldo y restauración', () => {
  it('restaura la auditoría con sus puntos, no conformidades y tareas hechas; queda en pausa', () => {
    const a = makeRoom();
    const id = startAudit(a.room);
    a.room.enterDepartment(id, 'seguridad');
    const req = a.room.taskRequest(id, 'seg-01-gafetes-autoridad');
    if (!req.ok) throw new Error(req.error.code);
    const task = content.taskById.get(req.data.taskId)!;
    a.advance(8_000);
    a.room.taskSubmit(id, {
      instanceId: req.data.instanceId,
      answers: req.data.evidences.map((e) => ({
        evidenceId: e.id,
        given: task.evidences.find((x) => x.id === e.id)!.answer,
        note: 'Hallazgo guardado.',
      })),
    });
    a.advance(60_000);

    const dir = tmp();
    const saved = a.room.session.players.get(id)!;
    const remainingAtSave = a.room.matchRemainingMs();
    writeBackup(dir, a.room);

    // «Servidor nuevo» mucho después de la caída
    const b = makeRoom();
    b.advance(30 * 60_000);
    const backups = findRestorableAll(dir, 2 * 60 * 60 * 1000, b.clock());
    expect(backups).toHaveLength(1);
    restoreBackup(b.room, backups[0]!);

    expect(b.room.session.id).toBe(a.room.session.id);
    expect(b.room.session.state).toBe('PAUSED');
    const restored = b.room.findByToken(saved.token)!;
    expect(restored.id).toBe(saved.id);
    expect(restored.points).toBe(saved.points);
    expect(restored.tasksCompleted).toBe(1);
    expect(restored.connected).toBe(false);
    expect(restored.answers[0]?.nc).toBe('none');
    expect(restored.answers[0]?.items[0]?.note).toBe('Hallazgo guardado.');
    expect(b.room.cardsFor(restored.id, 'seguridad')[0]?.status).toBe('done');
    // El tiempo caído no se descuenta de la auditoría
    expect(b.room.matchRemainingMs()).toBe(remainingAtSave);

    // Al reanudar, el reloj sigue desde donde estaba
    expect(b.room.facilitatorAction('resume').ok).toBe(true);
    b.advance(1_000);
    expect(b.room.matchRemainingMs()).toBe(remainingAtSave - 1_000);
  });

  it('restaura las terminadas (con su informe) y las viejas solo dentro del plazo', () => {
    const dir = tmp();
    const lobby = makeRoom();
    lobby.room.join('Solo entró');
    writeBackup(dir, lobby.room);
    expect(findRestorableAll(dir, 60_000, lobby.clock())).toHaveLength(0);

    const ended = makeRoom();
    startAudit(ended.room, 'Terminó');
    ended.room.facilitatorAction('end');
    writeBackup(dir, ended.room);
    const found = findRestorableAll(dir, 60_000, ended.clock());
    expect(found).toHaveLength(1);
    expect(found[0]!.report).not.toBeNull();

    const old = makeRoom();
    startAudit(old.room, 'Vieja');
    writeBackup(dir, old.room);
    expect(findRestorableAll(dir, 60_000, old.clock() + 3_600_000)).toHaveLength(0);
    expect(findRestorableAll(dir, 2 * 3_600_000, old.clock() + 3_600_000)).toHaveLength(2);
  });

  it('el respaldo no guarda tareas abiertas y se puede borrar todo', () => {
    const { room } = makeRoom();
    const id = startAudit(room);
    room.enterDepartment(id, 'seguridad');
    room.taskRequest(id, 'seg-01-gafetes-autoridad');
    expect(JSON.stringify(toBackup(room))).not.toMatch(/"open"/);
    const dir = tmp();
    writeBackup(dir, room);
    expect(fs.readdirSync(dir)).toHaveLength(1);
    clearBackups(dir);
    expect(fs.readdirSync(dir)).toHaveLength(0);
  });
});
