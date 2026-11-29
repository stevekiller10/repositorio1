import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { defaultGameSettings, gameSettingsSchema, incidentSchedule } from '@auditas/shared';
import type { GameSettings } from '@auditas/shared';
import { loadContent } from '../src/content/loader';
import type { Content } from '../src/content/loader';
import { findRestorable, restoreBackup, writeBackup } from '../src/export/session';
import { levelFor, levelParams } from '../src/game/levels';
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
  let t = 9_000_000;
  const room = new Room(content, defaultRoomConfig({ now: () => t }));
  return { room, advance: (ms: number) => (t += ms) };
}

function join(room: Room, n: number): string[] {
  return Array.from({ length: n }, (_, i) => {
    const res = room.join(`Jugador ${i + 1}`);
    if (!res.ok) throw new Error(res.error.message);
    return res.data.id;
  });
}

const custom = (): GameSettings => {
  const s = defaultGameSettings();
  s.matchSeconds = 300;
  s.maxPlayers = 12;
  s.tasksPerPlayer = 4;
  s.levels[1] = { n: 2, seconds: 40 };
  s.levelThresholds = { advanced: 2, critical: 5 };
  s.incidents = { everySec: 60, windowSec: 45, playersNeeded: 2, points: 300 };
  return s;
};

describe('validación de la configuración', () => {
  it('los valores por defecto son válidos y coinciden con las reglas del diseño', () => {
    const d = defaultGameSettings();
    expect(gameSettingsSchema.safeParse(d).success).toBe(true);
    expect(d.matchSeconds).toBe(1200);
    expect(d.levels[1]).toEqual({ n: 3, seconds: 54 });
    expect(d.incidents.everySec).toBe(180);
    expect(incidentSchedule(d.incidents.everySec, d.matchSeconds)).toEqual([
      180, 360, 540, 720, 900, 1080,
    ]);
  });

  it.each([
    ['duración fuera de rango', (s: GameSettings) => (s.matchSeconds = 10)],
    ['máximo de jugadores 0', (s: GameSettings) => (s.maxPlayers = 0)],
    ['más tareas por jugador que tareas existen', (s: GameSettings) => (s.tasksPerPlayer = 21)],
    ['evidencias decimales', (s: GameSettings) => (s.levels[2].n = 2.5)],
    ['tiempo demasiado corto', (s: GameSettings) => (s.levels[3].seconds = 2)],
    [
      'nivel 3 antes que el 2',
      (s: GameSettings) => (s.levelThresholds = { advanced: 6, critical: 6 }),
    ],
    ['incidentes demasiado seguidos', (s: GameSettings) => (s.incidents.everySec = 30)],
    [
      'incidentes más seguidos que su ventana',
      (s: GameSettings) => ((s.incidents.everySec = 60), (s.incidents.windowSec = 90)),
    ],
    ['frecuencia decimal', (s: GameSettings) => (s.incidents.everySec = 90.5)],
    ['valor no numérico', (s: GameSettings) => (s.maxPlayers = NaN)],
  ])('rechaza: %s', (_name, mutate) => {
    const s = defaultGameSettings();
    mutate(s);
    const res = gameSettingsSchema.safeParse(s);
    expect(res.success).toBe(false);
  });

  it('permite una partida sin incidentes', () => {
    const s = defaultGameSettings();
    s.incidents.everySec = 0;
    expect(gameSettingsSchema.safeParse(s).success).toBe(true);
    expect(incidentSchedule(0, 1200)).toEqual([]);
  });
});

describe('la configuración gobierna la partida', () => {
  it('se puede cambiar en la sala y en el tutorial, no después de iniciar', () => {
    const { room } = makeRoom();
    join(room, 3);
    expect(room.updateSettings(custom()).ok).toBe(true);
    room.facilitatorAction('tutorial');
    expect(room.updateSettings(custom()).ok).toBe(true);
    room.facilitatorAction('start');
    const res = room.updateSettings(defaultGameSettings());
    expect(res.ok).toBe(false);
    expect(room.getSettings().matchSeconds).toBe(300);
    room.facilitatorAction('pause');
    expect(room.updateSettings(defaultGameSettings()).ok).toBe(false);
  });

  it('no deja bajar el máximo por debajo de los jugadores ya presentes', () => {
    const { room } = makeRoom();
    join(room, 3);
    const s = custom();
    s.maxPlayers = 2;
    expect(room.updateSettings(s).ok).toBe(false);
  });

  it('duración, meta por jugador y máximo se aplican al iniciar', () => {
    const { room } = makeRoom();
    join(room, 3);
    room.updateSettings(custom());
    expect(room.publicState().matchMs).toBe(300_000);
    room.facilitatorAction('start');
    const st = room.publicState();
    expect(st.targetTotal).toBe(12); // 3 jugadores × 4 tareas
    expect(st.remainingMs).toBe(300_000);
    // Con el máximo en 12 sigue habiendo cupo; con 3 ya no.
    const s = custom();
    const { room: r2 } = makeRoom();
    join(r2, 3);
    s.maxPlayers = 3;
    r2.updateSettings(s);
    expect(r2.join('Otro').ok).toBe(false);
  });

  it('niveles: evidencias, tiempos y umbrales cambian', () => {
    const s = custom();
    expect(levelParams(1, 'classify', s.levels)).toEqual({ n: 2, seconds: 40 });
    expect(levelFor(1, s.levelThresholds)).toBe(1);
    expect(levelFor(2, s.levelThresholds)).toBe(2);
    expect(levelFor(5, s.levelThresholds)).toBe(3);
    // Sin ajustes se usan las reglas por defecto (4 y 8).
    expect(levelFor(4)).toBe(2);
    expect(levelFor(8)).toBe(3);
  });

  it('los incidentes usan el minuto, la ventana y los jugadores configurados', () => {
    const { room, advance } = makeRoom();
    const ids = join(room, 3);
    room.updateSettings(custom());
    room.facilitatorAction('start');
    for (const id of ids) room.enterDepartment(id, 'tecnologia');

    advance(59_000);
    room.tick();
    expect(room.publicState().incident).toBeNull();
    advance(2_000);
    room.tick();
    const inc = room.publicState().incident;
    expect(inc).not.toBeNull();
    expect(inc!.needed).toBe(2);
    expect(inc!.remainingMs).toBeLessThanOrEqual(45_000);
  });

  it('la sesión nueva conserva la configuración y regenera los incidentes', () => {
    const { room } = makeRoom();
    join(room, 2);
    room.updateSettings(custom());
    expect(room.session.incidents).toHaveLength(4); // cada minuto en una partida de 5
    room.facilitatorAction('start');
    room.facilitatorAction('end');
    room.facilitatorAction('reset');
    expect(room.getSettings().matchSeconds).toBe(300);
    expect(room.session.incidents).toHaveLength(4);
    expect(room.session.incidents[0]!.startsAtSec).toBe(60);
  });

  it('el respaldo guarda la configuración y se restaura tras una caída', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'auditas-settings-'));
    tmpDirs.push(dir);
    const { room, advance } = makeRoom();
    join(room, 3);
    room.updateSettings(custom());
    room.facilitatorAction('start');
    advance(20_000);
    writeBackup(dir, room);

    const fresh = makeRoom().room; // arranca con la configuración por defecto
    expect(fresh.getSettings().matchSeconds).toBe(1200);
    const backup = findRestorable(dir, 60_000, room.now());
    expect(backup).not.toBeNull();
    restoreBackup(fresh, backup!);
    expect(fresh.getSettings()).toEqual(custom());
    expect(fresh.session.state).toBe('PAUSED');
  });
});

describe('varias partidas seguidas', () => {
  it('«nueva sesión» quita a los desconectados y conserva a los conectados', () => {
    const { room } = makeRoom();
    const ids = join(room, 3);
    room.facilitatorAction('start');
    room.setConnected(ids[2]!, false);
    room.facilitatorAction('end');
    room.facilitatorAction('reset');
    expect(room.session.state).toBe('LOBBY');
    expect(room.session.players.size).toBe(2);
    expect(room.session.players.has(ids[2]!)).toBe(false);
  });

  it('«jugar otra vez» reinicia y arranca la auditoría sin tutorial, desde cualquier estado', () => {
    const { room, advance } = makeRoom();
    const ids = join(room, 2);
    room.facilitatorAction('start');
    room.enterDepartment(ids[0]!, 'tecnologia');
    advance(30_000);
    room.facilitatorAction('end');
    const firstId = room.session.id;
    expect(room.facilitatorAction('restart').ok).toBe(true);
    expect(room.session.state).toBe('PLAYING');
    expect(room.session.id).not.toBe(firstId);
    expect(room.session.players.size).toBe(2);
    expect(room.session.completed.tecnologia).toBe(0);
    expect(room.report).toBeNull();
    // También funciona descartando una partida en curso.
    expect(room.facilitatorAction('restart').ok).toBe(true);
    expect(room.session.state).toBe('PLAYING');
  });

  it('«jugar otra vez» falla si no hay jugadores conectados', () => {
    const { room } = makeRoom();
    const ids = join(room, 1);
    room.setConnected(ids[0]!, false);
    expect(room.facilitatorAction('restart').ok).toBe(false);
    expect(room.session.state).toBe('LOBBY');
  });
});
