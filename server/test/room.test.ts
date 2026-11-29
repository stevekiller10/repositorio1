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
    expect(res.data.nc).toBe('none');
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

  it('cada tarea se hace una sola vez y en el orden de su departamento', () => {
    const { room } = makeRoom();
    const [id] = joinPlayers(room, 1);
    startMatch(room);
    room.enterDepartment(id!, 'tecnologia');
    const chain = chainOf('tecnologia');
    expect(chain.map((t) => t.order)).toEqual([1, 2, 3, 4, 5]);

    // Al principio solo está disponible la primera.
    let cards = room.cardsFor(id!, 'tecnologia');
    expect(cards.map((c) => c.status)).toEqual([
      'available',
      'locked',
      'locked',
      'locked',
      'locked',
    ]);
    const skip = room.taskRequest(id!, chain[1]!.id);
    expect(!skip.ok && skip.error.code).toBe('TASK_LOCKED');

    play(room, id!, chain[0]!.id);
    cards = room.cardsFor(id!, 'tecnologia');
    expect(cards.map((c) => c.status)).toEqual(['done', 'available', 'locked', 'locked', 'locked']);
    expect(cards[0]!.nc).toBe('none');
    const repeat = room.taskRequest(id!, chain[0]!.id);
    expect(!repeat.ok && repeat.error.code).toBe('TASK_DONE');
    expect(room.taskRequest(id!, chain[1]!.id).ok).toBe(true);
  });

  it('una tarea fallida igualmente suma cobertura y el nivel sube a las 4 tareas', () => {
    const { room, advance } = makeRoom();
    const [id] = joinPlayers(room, 1);
    startMatch(room);
    for (const dept of DEPARTMENT_IDS) {
      room.enterDepartment(id!, dept);
      const res = play(room, id!, FIRST[dept], { correct: false, advance: () => advance(5_000) });
      expect(res.points).toBe(0);
      expect(res.nc).toBe('major');
    }
    for (const dept of DEPARTMENT_IDS) expect(room.session.completed[dept]).toBe(1);
    expect(room.getPlayer(id!)!.level).toBe(2);
    expect(room.selfState(id!)!.ncMajor).toBe(4);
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
    expect(res.ok && res.data.nc).toBe('major');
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

describe('Room: no conformidades', () => {
  // Respuesta equivocada que no dispara la regla de «hallazgo real sin detectar».
  const wrongOf = (answer: string) => (answer === 'no_aplica' ? 'conformidad' : 'no_aplica');
  const breakFirst = (n: number) => (answers: { evidenceId: string; given: string | null }[]) => {
    const task = content.taskById.get(FIRST.seguridad)!;
    for (const a of answers.slice(0, n)) {
      const real = task.evidences.find((e) => e.id === a.evidenceId)!;
      a.given = wrongOf(real.answer);
    }
  };
  const rawPoints = (correct: number) => Math.round(100 * (correct / 3) * (1 + (0.5 * 34) / 54));

  it('sin errores no hay no conformidad ni descuento', () => {
    const { room, advance } = makeRoom();
    const [id] = joinPlayers(room, 1);
    startMatch(room);
    room.enterDepartment(id!, 'seguridad');
    const res = play(room, id!, FIRST.seguridad, { advance: () => advance(20_000) });
    expect(res.nc).toBe('none');
    expect(res.ncPenalty).toBe(0);
  });

  it('un error es menor y resta puntos; dos errores son mayor', () => {
    const { room, advance } = makeRoom();
    const [a, b] = joinPlayers(room, 2);
    startMatch(room);
    room.enterDepartment(a!, 'seguridad');
    room.enterDepartment(b!, 'seguridad');

    const minor = play(room, a!, FIRST.seguridad, {
      advance: () => advance(20_000),
      tweak: breakFirst(1),
    });
    expect(minor.nc).toBe('minor');
    expect(minor.points).toBe(Math.max(0, rawPoints(2) - 25));
    expect(room.selfState(a!)!.ncMinor).toBe(1);

    const major = play(room, b!, FIRST.seguridad, { tweak: breakFirst(2) });
    expect(major.nc).toBe('major');
    expect(major.points).toBe(0);
    expect(room.selfState(b!)!.ncMajor).toBe(1);
    expect(room.selfState(b!)!.ncMinor).toBe(0);
  });

  it('el informe recoge las no conformidades por control, el dictamen y la medalla', () => {
    const { room } = makeRoom();
    const [a, b] = joinPlayers(room, 2);
    startMatch(room);
    room.enterDepartment(a!, 'seguridad');
    room.enterDepartment(b!, 'seguridad');
    play(room, a!, FIRST.seguridad, { tweak: breakFirst(1) });
    play(room, b!, FIRST.seguridad, { tweak: breakFirst(2) });
    room.facilitatorAction('end');
    const report = room.report!;
    expect(report.ncMajor).toBe(1);
    expect(report.ncMinor).toBe(1);
    const stat = report.ncByControl.find((c) => c.controlId === 'A.5.2')!;
    expect(stat).toMatchObject({ major: 1, minor: 1, tasks: 2 });
    expect(report.opinion).toBe('no_conforme'); // 1 mayor de 2 tareas
    expect(report.medal).toBe('bronce');
    const mine = report.ranking.find((r) => r.playerId === a)!;
    expect(mine.ncMinor).toBe(1);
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
    expect(room.report?.opinion).toBe('conforme');
    expect(room.report?.medal).toBe('oro');
  });

  it('la meta no supera las tareas de la cadena aunque se configure más alta', () => {
    const { room } = makeRoom();
    joinPlayers(room, 2);
    room.updateSettings({ ...room.getSettings(), tasksPerPlayer: 50 });
    room.facilitatorAction('start');
    expect(room.session.targetTotal).toBe(2 * 20);
  });
});

describe('Room: incidentes', () => {
  function goToIncident(room: Room, advance: (ms: number) => void) {
    advance(360_000);
    room.tick();
    expect(room.publicState().incident).not.toBeNull();
  }

  it('se activan a los 6:00 y los jugadores aportan hasta resolverlo', () => {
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
