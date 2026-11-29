import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { DEPARTMENT_IDS } from '@auditas/shared';
import type { DepartmentId, TaskInstancePublic } from '@auditas/shared';
import { loadContent } from '../src/content/loader';
import type { Content } from '../src/content/loader';
import { Room, defaultRoomConfig } from '../src/room/Room';

const contentDir = path.resolve(__dirname, '..', '..', 'content');
let content: Content;

beforeAll(() => {
  content = loadContent(contentDir).content!;
});

function makeRoom(overrides: Parameters<typeof defaultRoomConfig>[0] = {}) {
  let t = 1_000_000;
  const room = new Room(content, defaultRoomConfig({ now: () => t, ...overrides }));
  return {
    room,
    advance: (ms: number) => {
      t += ms;
    },
    clock: () => t,
  };
}

function joinPlayers(room: Room, n: number): string[] {
  return Array.from({ length: n }, (_, i) => {
    const res = room.join(`Jugador ${i + 1}`);
    if (!res.ok) throw new Error(res.error.message);
    return res.data.id;
  });
}

/** Responde bien: recupera la respuesta del contenido. */
function answerAll(_room: Room, inst: TaskInstancePublic, correct = true) {
  const task = content.taskById.get(inst.taskId)!;
  return inst.evidences.map((e) => {
    const full = task.evidences.find((x) => x.id === e.id)!;
    return { evidenceId: e.id, given: correct ? full.answer : null };
  });
}

/** Pide y envía una tarea concreta. Con correct=false deja todas las respuestas en blanco. */
function play(
  room: Room,
  id: string,
  taskId: string,
  opts: {
    correct?: boolean;
    advance?: () => void;
    tweak?: (a: { evidenceId: string; given: string | null }[]) => void;
  } = {},
) {
  const req = room.taskRequest(id, taskId);
  if (!req.ok) throw new Error(`no se pudo pedir ${taskId}: ${req.error.code}`);
  opts.advance?.();
  const answers = answerAll(room, req.data, opts.correct ?? true);
  opts.tweak?.(answers);
  const res = room.taskSubmit(id, { instanceId: req.data.instanceId, answers });
  if (!res.ok) throw new Error(`no se pudo enviar ${taskId}: ${res.error.code}`);
  return res.data;
}

/** Tareas jugables de un departamento en el orden de su cadena. */
function chainOf(dept: DepartmentId) {
  return content.tasks
    .filter((t) => t.department === dept && !t.isIncident && !t.isPractice)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

/** Primera tarea de cada departamento (las cuatro son de clasificar o de tablas: no dependen de otras). */
const FIRST: Record<DepartmentId, string> = {
  tecnologia: 'tec-01-autor-revisor',
  seguridad: 'seg-01-gafetes-autoridad',
  operaciones: 'ope-01-manual-pared',
  gerencia: 'ger-01-tablon-politicas',
};

function startMatch(room: Room) {
  expect(room.facilitatorAction('tutorial').ok).toBe(true);
  expect(room.facilitatorAction('start').ok).toBe(true);
}

describe('Room: fases y nombres', () => {
  it('recorta el nombre y agrega " (2)" a los repetidos', () => {
    const { room } = makeRoom();
    const a = room.join('  Ana   Pérez ');
    const b = room.join('ana pérez');
    expect(a.ok && a.data.name).toBe('Ana Pérez');
    expect(b.ok && b.data.name).toBe('ana pérez (2)');
    expect(room.join('   ').ok).toBe(false);
    const long = room.join('x'.repeat(100));
    expect(long.ok && long.data.name.length).toBe(40);
  });

  it('rechaza más jugadores que el máximo', () => {
    const { room } = makeRoom({ maxPlayers: 2 });
    joinPlayers(room, 2);
    const res = room.join('Extra');
    expect(!res.ok && res.error.code).toBe('ROOM_FULL');
  });

  it('el flujo respeta el orden de fases', () => {
    const { room } = makeRoom();
    joinPlayers(room, 1);
    expect(room.facilitatorAction('pause').ok).toBe(false);
    expect(room.facilitatorAction('tutorial').ok).toBe(true);
    expect(room.facilitatorAction('tutorial').ok).toBe(false);
    expect(room.facilitatorAction('start').ok).toBe(true);
    expect(room.session.state).toBe('PLAYING');
    expect(room.facilitatorAction('pause').ok).toBe(true);
    expect(room.facilitatorAction('resume').ok).toBe(true);
    expect(room.facilitatorAction('end').ok).toBe(true);
    expect(room.session.state).toBe('ENDED');
  });
});

describe('Room: práctica', () => {
  it('da 0 puntos, no suma cobertura y deja al jugador listo', () => {
    const { room } = makeRoom();
    const [id] = joinPlayers(room, 1);
    room.facilitatorAction('tutorial');
    const req = room.practiceRequest(id!);
    expect(req.ok).toBe(true);
    if (!req.ok) return;
    expect(req.data.evidences).toHaveLength(2);
    expect(req.data.durationMs).toBe(30_000);
    const res = room.practiceSubmit(id!, {
      instanceId: req.data.instanceId,
      answers: answerAll(room, req.data),
    });
    expect(res.ok && res.data.points).toBe(0);
    const p = room.getPlayer(id!)!;
    expect(p.stage).toBe('ready');
    expect(p.tasksCompleted).toBe(0);
    expect(room.session.completed).toEqual({
      tecnologia: 0,
      seguridad: 0,
      operaciones: 0,
      gerencia: 0,
    });
    expect(room.practiceRequest(id!).ok).toBe(false);
  });
});

describe('Room: tareas', () => {
  it('la instancia no revela respuestas ni motivos', () => {
    const { room } = makeRoom();
    const [id] = joinPlayers(room, 1);
    startMatch(room);
    room.enterDepartment(id!, 'seguridad');
    const req = room.taskRequest(id!, FIRST.seguridad);
    expect(req.ok).toBe(true);
    if (!req.ok) return;
    const json = JSON.stringify(req.data);
    expect(json).not.toMatch(/"answer"|"why"|validated/);
    expect(req.data.level).toBe(1);
    expect(req.data.evidences).toHaveLength(3);
    expect(req.data.durationMs).toBe(54_000);
  });

  it('exige estar en el departamento de la tarea', () => {
    const { room } = makeRoom();
    const [id] = joinPlayers(room, 1);
    startMatch(room);
    room.enterDepartment(id!, 'gerencia');
    const res = room.taskRequest(id!, FIRST.seguridad);
    expect(res.ok).toBe(false);
  });

  it('califica, suma puntos y cobertura; un segundo envío se rechaza', () => {
    const { room, advance } = makeRoom();
    const [id] = joinPlayers(room, 1);
    startMatch(room);
    room.enterDepartment(id!, 'seguridad');
    const req = room.taskRequest(id!, FIRST.seguridad);
    if (!req.ok) throw new Error('sin instancia');
    advance(20_000);
    const answers = answerAll(room, req.data);
    const res = room.taskSubmit(id!, { instanceId: req.data.instanceId, answers });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.correctCount).toBe(3);
    expect(res.data.points).toBe(Math.round(100 * 1 * 1 * (1 + (0.5 * 34) / 54)));
    expect(room.session.completed.seguridad).toBe(1);
    expect(room.coverage().total).toBeGreaterThan(0);
    expect(room.getPlayer(id!)!.tasksCompleted).toBe(1);

    const again = room.taskSubmit(id!, { instanceId: req.data.instanceId, answers });
    expect(!again.ok && again.error.code).toBe('ALREADY_SUBMITTED');
  });

  it('otro jugador no puede enviar la instancia ajena', () => {
    const { room } = makeRoom();
    const [a, b] = joinPlayers(room, 2);
    startMatch(room);
    room.enterDepartment(a!, 'seguridad');
    const req = room.taskRequest(a!, FIRST.seguridad);
    if (!req.ok) throw new Error('sin instancia');
    const res = room.taskSubmit(b!, { instanceId: req.data.instanceId, answers: [] });
    expect(!res.ok && res.error.code).toBe('INSTANCE_NOT_YOURS');
  });

  it('las tareas se hacen en cualquier orden, pero cada jugador las hace una sola vez', () => {
    const { room } = makeRoom();
    const [a, b] = joinPlayers(room, 2);
    startMatch(room);
    room.enterDepartment(a!, 'tecnologia');
    room.enterDepartment(b!, 'tecnologia');
    const chain = chainOf('tecnologia');
    expect(room.cardsFor(a!, 'tecnologia').map((c) => c.status)).toEqual(
      Array(5).fill('available'),
    );

    // Sin orden obligatorio: se puede empezar por la tercera y seguir por la última.
    play(room, a!, chain[2]!.id);
    play(room, a!, chain[4]!.id);
    const cards = room.cardsFor(a!, 'tecnologia');
    expect(cards.map((c) => c.status)).toEqual([
      'available',
      'available',
      'done',
      'available',
      'done',
    ]);
    expect(cards.find((c) => c.taskId === chain[2]!.id)!.timesDone).toBe(1);

    // No se puede volver a hacer una tarea terminada…
    const again = room.taskRequest(a!, chain[2]!.id);
    expect(!again.ok && again.error.code).toBe('TASK_DONE');
    expect(room.getPlayer(a!)!.tasksCompleted).toBe(2);
    // …pero las demás siguen disponibles
    expect(room.taskRequest(a!, chain[0]!.id).ok).toBe(true);

    // El avance es de cada jugador: lo que hizo A sigue disponible para B.
    expect(room.cardsFor(b!, 'tecnologia').every((c) => c.status === 'available')).toBe(true);
    expect(room.taskRequest(b!, chain[2]!.id).ok).toBe(true);
  });

  it('la meta no supera las tareas que hay aunque se configure más alta', () => {
    const { room } = makeRoom();
    joinPlayers(room, 2);
    const settings = room.getSettings();
    settings.tasksPerPlayer = 20;
    room.updateSettings(settings);
    room.facilitatorAction('start');
    expect(room.session.targetTotal).toBe(2 * 20);
    expect(room.session.targets).toEqual({
      tecnologia: 10,
      seguridad: 10,
      operaciones: 10,
      gerencia: 10,
    });
  });

  it('una tarea fallida igualmente suma cobertura y el nivel sube a las 4 tareas', () => {
    const { room, advance } = makeRoom();
    const [id] = joinPlayers(room, 1);
    startMatch(room);
    for (const dept of DEPARTMENT_IDS) {
      room.enterDepartment(id!, dept);
      const res = play(room, id!, FIRST[dept], { correct: false, advance: () => advance(5_000) });
      expect(res.points).toBe(0);
    }
    for (const dept of DEPARTMENT_IDS) expect(room.session.completed[dept]).toBe(1);
    expect(room.getPlayer(id!)!.level).toBe(2);
    room.enterDepartment(id!, 'tecnologia');
    const next = room.taskRequest(id!, chainOf('tecnologia')[1]!.id);
    expect(next.ok && next.data.evidences).toHaveLength(4); // nivel 2: 4 evidencias
  });

  it('una tarea enviada muy tarde anula las respuestas', () => {
    const { room, advance } = makeRoom();
    const [id] = joinPlayers(room, 1);
    startMatch(room);
    room.enterDepartment(id!, 'seguridad');
    const req = room.taskRequest(id!, FIRST.seguridad);
    if (!req.ok) throw new Error('sin instancia');
    advance(54_000 + 5_000);
    const res = room.taskSubmit(id!, {
      instanceId: req.data.instanceId,
      answers: answerAll(room, req.data),
    });
    expect(res.ok && res.data.correctCount).toBe(0);
    expect(res.ok && res.data.timedOut).toBe(true);
  });

  it('no se puede pedir tareas en pausa', () => {
    const { room } = makeRoom();
    const [id] = joinPlayers(room, 1);
    startMatch(room);
    room.enterDepartment(id!, 'seguridad');
    room.facilitatorAction('pause');
    const res = room.taskRequest(id!, FIRST.seguridad);
    expect(!res.ok && res.error.code).toBe('GAME_PAUSED');
  });

  it('la pausa congela el reloj de la partida y de la tarea', () => {
    const { room, advance } = makeRoom();
    const [id] = joinPlayers(room, 1);
    startMatch(room);
    room.enterDepartment(id!, 'seguridad');
    const req = room.taskRequest(id!, FIRST.seguridad);
    if (!req.ok) throw new Error('sin instancia');
    advance(10_000);
    room.facilitatorAction('pause');
    const remainingAtPause = room.matchRemainingMs();
    advance(5 * 60_000);
    expect(room.matchRemainingMs()).toBe(remainingAtPause);
    room.facilitatorAction('resume');
    expect(room.matchRemainingMs()).toBe(remainingAtPause);
    const res = room.taskSubmit(id!, {
      instanceId: req.data.instanceId,
      answers: answerAll(room, req.data),
    });
    expect(res.ok && res.data.timedOut).toBe(false);
    expect(res.ok && res.data.timeUsedMs).toBe(10_000);
  });
});

describe('Room: fin de partida', () => {
  it('termina por tiempo', () => {
    const { room, advance } = makeRoom();
    joinPlayers(room, 1);
    startMatch(room);
    advance(20 * 60_000 + 1);
    room.tick();
    expect(room.session.state).toBe('ENDED');
    expect(room.session.endReason).toBe('time');
    expect(room.report?.status).toBe('partial');
  });

  it('termina al llegar la cobertura al 100 %', () => {
    const { room, advance } = makeRoom();
    const [id] = joinPlayers(room, 1); // T = 10 repartido por igual: 3, 3, 2 y 2
    startMatch(room);
    expect(room.session.targets).toEqual({
      tecnologia: 3,
      seguridad: 3,
      operaciones: 2,
      gerencia: 2,
    });
    for (const dept of DEPARTMENT_IDS) {
      room.enterDepartment(id!, dept);
      for (const task of chainOf(dept).slice(0, room.session.targets[dept])) {
        play(room, id!, task.id, { advance: () => advance(3_000) });
      }
    }
    expect(room.session.state).toBe('ENDED');
    expect(room.session.endReason).toBe('complete');
    expect(room.report?.status).toBe('complete');
    expect(room.report?.podium[0]?.playerId).toBe(id);
    expect(room.report?.medal).toBe('oro');
  });
});

describe('Room: incidentes', () => {
  function goToIncident(room: Room, advance: (ms: number) => void) {
    advance(180_000);
    room.tick();
    expect(room.publicState().incident).not.toBeNull();
  }

  it('se activan a los 3:00 y los jugadores aportan hasta resolverlo', () => {
    const { room, advance } = makeRoom();
    const ids = joinPlayers(room, 4);
    startMatch(room);
    for (const id of ids) room.enterDepartment(id, 'operaciones');
    goToIncident(room, advance);
    expect(room.publicState().incident?.needed).toBe(3);

    const events: string[] = [];
    room.on('incident:end', (p) => events.push(p.success ? 'ok' : 'fail'));
    const before = room.session.bonusTasks;
    for (const id of ids.slice(0, 3)) {
      const req = room.taskRequest(id, 'ope-incidente');
      if (!req.ok) throw new Error(req.error.code);
      advance(10_000);
      const res = room.taskSubmit(id, {
        instanceId: req.data.instanceId,
        answers: answerAll(room, req.data),
      });
      expect(res.ok && res.data.incident?.joined).toBe(true);
    }
    expect(events).toEqual(['ok']);
    expect(room.session.bonusTasks).toBe(before + Math.round(0.03 * room.session.targetTotal));
    // +150 a quienes participaron, además de los puntos de la tarea
    expect(room.getPlayer(ids[0]!)!.points).toBeGreaterThanOrEqual(150);
    expect(room.getPlayer(ids[3]!)!.points).toBe(0);
    // Las tareas de incidente no cuentan para el nivel ni para la meta de Operaciones
    expect(room.getPlayer(ids[0]!)!.tasksCompleted).toBe(0);
    expect(room.session.completed.operaciones).toBe(0);
    expect(room.publicState().incident).toBeNull();
  });

  it('reaparecen cada 3 minutos durante toda la partida, sin importar su duración', () => {
    const { room, advance } = makeRoom();
    joinPlayers(room, 3);
    startMatch(room);
    // Partida de 20 minutos: 3:00, 6:00, 9:00, 12:00, 15:00 y 18:00.
    expect(room.session.incidents.map((i) => i.startsAtSec)).toEqual([
      180, 360, 540, 720, 900, 1080,
    ]);

    const seen: number[] = [];
    room.on('incident:start', (p) => seen.push(p.id));
    for (let minute = 1; minute <= 12; minute++) {
      advance(60_000);
      room.tick();
    }
    // A los 12 minutos ya salieron 4 incidentes: los 3 primeros se agotaron sin resolverse y el cuarto está en curso.
    expect(seen).toEqual([1, 2, 3, 4]);
    expect(room.session.incidents.slice(0, 3).every((i) => i.success === false)).toBe(true);
    expect(room.publicState().incident?.id).toBe(4);
  });

  it('una partida más larga o más corta no cambia la frecuencia', () => {
    const long = makeRoom({ matchSeconds: 3600 }).room;
    expect(long.session.incidents).toHaveLength(19);
    expect(long.session.incidents[1]!.startsAtSec - long.session.incidents[0]!.startsAtSec).toBe(
      180,
    );
    const short = makeRoom({ matchSeconds: 400 }).room;
    expect(short.session.incidents.map((i) => i.startsAtSec)).toEqual([180, 360]);
  });

  it('un jugador solo puede aportar una vez por evento', () => {
    const { room, advance } = makeRoom();
    const [a] = joinPlayers(room, 3);
    startMatch(room);
    room.enterDepartment(a!, 'operaciones');
    goToIncident(room, advance);
    const req = room.taskRequest(a!, 'ope-incidente');
    if (!req.ok) throw new Error(req.error.code);
    room.taskSubmit(a!, { instanceId: req.data.instanceId, answers: answerAll(room, req.data) });
    const again = room.taskRequest(a!, 'ope-incidente');
    expect(!again.ok && again.error.code).toBe('INCIDENT_ALREADY_JOINED');
  });

  it('fracasa sin penalización cuando vence la ventana', () => {
    const { room, advance } = makeRoom();
    const [a] = joinPlayers(room, 3);
    startMatch(room);
    room.enterDepartment(a!, 'operaciones');
    goToIncident(room, advance);
    const before = room.session.bonusTasks;
    advance(91_000);
    room.tick();
    expect(room.publicState().incident).toBeNull();
    expect(room.session.bonusTasks).toBe(before);
    const late = room.taskRequest(a!, 'ope-incidente');
    expect(!late.ok && late.error.code).toBe('INCIDENT_NOT_ACTIVE');
    expect(room.session.incidents[0]!.success).toBe(false);
  });
});
