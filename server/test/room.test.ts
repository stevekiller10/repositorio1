import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { DEPARTMENT_IDS, RECORD_QUERY_LIMIT, REASONING_POINTS } from '@auditas/shared';
import type { DepartmentId, TaskInstancePublic, TaskResult } from '@auditas/shared';
import { loadContent } from '../src/content/loader';
import type { Content } from '../src/content/loader';
import { Room, defaultRoomConfig } from '../src/room/Room';

const contentDir = path.resolve(__dirname, '..', '..', 'content');
let content: Content;

beforeAll(() => {
  content = loadContent(contentDir).content!;
});

function makeRoom() {
  let t = 1_000_000;
  const room = new Room(content, defaultRoomConfig({ now: () => t, maxPlayers: 1 }));
  return {
    room,
    advance: (ms: number) => {
      t += ms;
    },
  };
}

/** Una persona entra y queda en el tutorial, como en el servidor real. */
function newPlayer(room: Room, name = 'Ana'): string {
  const res = room.join(name);
  if (!res.ok) throw new Error(res.error.message);
  room.facilitatorAction('tutorial');
  return res.data.id;
}

/** Entra, hace la práctica y empieza la auditoría. */
function startAudit(room: Room, name = 'Ana'): string {
  const id = newPlayer(room, name);
  const req = room.practiceRequest(id);
  if (!req.ok) throw new Error(req.error.code);
  const done = room.practiceSubmit(id, { instanceId: req.data.instanceId, answers: [] });
  if (!done.ok) throw new Error(done.error.code);
  expect(room.facilitatorAction('start').ok).toBe(true);
  return id;
}

type Plan = (ev: { answer: string }, index: number) => string | null;
const right: Plan = (ev) => ev.answer;
const wrongOf = (answer: string) => (answer === 'no_aplica' ? 'conformidad' : 'no_aplica');

/** Cómo elige el hallazgo: el correcto, uno incorrecto o ninguno. */
type Pick = 'right' | 'wrong' | 'none';

/** Pide y entrega una tarea concreta, decidiendo según `plan` y eligiendo hallazgos según `pick`. */
function play(
  room: Room,
  id: string,
  taskId: string,
  plan: Plan = right,
  advance?: () => void,
  pick: Pick | ((index: number) => Pick) = 'none',
): TaskResult {
  const task = content.taskById.get(taskId)!;
  room.enterDepartment(id, task.department);
  const req = room.taskRequest(id, taskId);
  if (!req.ok) throw new Error(`no se pudo pedir ${taskId}: ${req.error.code}`);
  advance?.();
  const res = room.taskSubmit(id, {
    instanceId: req.data.instanceId,
    answers: req.data.evidences.map((e, i) => {
      const full = task.evidences.find((x) => x.id === e.id)!;
      const how = typeof pick === 'function' ? pick(i) : pick;
      const choice =
        how === 'none'
          ? null
          : (e.options.find((o) => (o.text === full.finding) === (how === 'right'))?.id ?? null);
      return {
        evidenceId: e.id,
        given: plan(full, i) as 'conformidad' | 'no_conformidad' | 'no_aplica' | null,
        choice,
      };
    }),
  });
  if (!res.ok) throw new Error(`no se pudo enviar ${taskId}: ${res.error.code}`);
  return res.data;
}

/** Tareas jugables de un departamento. */
const tasksOf = (dept: DepartmentId) =>
  content.tasks.filter((t) => t.department === dept && !t.isIncident && !t.isPractice);
const FIRST = 'seg-01-gafetes-autoridad';

describe('Room: entrada, tutorial y práctica', () => {
  it('recorta el nombre y limita su largo', () => {
    const { room } = makeRoom();
    const a = room.join('  Ana   Pérez ');
    expect(a.ok && a.data.name).toBe('Ana Pérez');
    expect(room.join('otra').ok).toBe(false); // sala individual: ya está ocupada
  });

  it('exige nombre', () => {
    const { room } = makeRoom();
    const res = room.join('   ');
    expect(!res.ok && res.error.code).toBe('NAME_REQUIRED');
  });

  it('el tutorial lleva a la práctica y luego a «listo»; la práctica no suma puntos', () => {
    const { room } = makeRoom();
    const id = newPlayer(room);
    expect(room.getPlayer(id)!.stage).toBe('tutorial');
    const req = room.practiceRequest(id);
    if (!req.ok) throw new Error(req.error.code);
    expect(req.data.kind).toBe('practice');
    expect(room.getPlayer(id)!.stage).toBe('practice');
    const res = room.practiceSubmit(id, { instanceId: req.data.instanceId, answers: [] });
    expect(res.ok && res.data.points).toBe(0);
    expect(room.getPlayer(id)!.stage).toBe('ready');
    expect(room.session.completed).toEqual({
      tecnologia: 0,
      seguridad: 0,
      operaciones: 0,
      gerencia: 0,
    });
    expect(room.practiceRequest(id).ok).toBe(false);
  });
});

describe('Room: tareas', () => {
  it('la instancia no revela respuestas, motivos, criterios ni el contenido de los registros', () => {
    const { room } = makeRoom();
    const id = startAudit(room);
    room.enterDepartment(id, 'seguridad');
    const req = room.taskRequest(id, FIRST);
    if (!req.ok) throw new Error(req.error.code);
    expect(JSON.stringify(req.data)).not.toMatch(
      /"answer"|"why"|"finding"|"distractors"|"detail"|validated|"correct"/,
    );
    expect(req.data.level).toBe(1);
    expect(req.data.evidences).toHaveLength(2);
    expect(req.data.durationMs).toBe(200_000);
    expect(req.data.queryLimit).toBe(RECORD_QUERY_LIMIT);
    expect(req.data.evidences.every((e) => e.records.length > RECORD_QUERY_LIMIT)).toBe(true);
    // Cada caso ofrece 4 opciones de hallazgo con ids distintos, sin indicar cuál es la correcta.
    for (const e of req.data.evidences) {
      expect(e.options).toHaveLength(4);
      expect(new Set(e.options.map((o) => o.id)).size).toBe(4);
    }
  });

  it('exige estar en el departamento de la tarea', () => {
    const { room } = makeRoom();
    const id = startAudit(room);
    room.enterDepartment(id, 'gerencia');
    expect(room.taskRequest(id, FIRST).ok).toBe(false);
  });

  it('califica la decisión, suma puntos y cobertura', () => {
    const { room, advance } = makeRoom();
    const id = startAudit(room);
    const res = play(room, id, FIRST, right, () => advance(20_000));
    expect(res.correctCount).toBe(2);
    expect(res.nc).toBe('none');
    // 100 × nivel 1 × precisión 1 × (1 + 0,5 × tiempo restante / límite); sin hallazgos no hay razonamiento
    expect(res.points).toBe(Math.round(100 * (1 + (0.5 * 180) / 200)));
    expect(res.reasoningPoints).toBe(0);
    expect(room.session.completed.seguridad).toBe(1);
    expect(room.coverage().total).toBeCloseTo(1 / 20);
    expect(room.getPlayer(id)!.tasksCompleted).toBe(1);
  });

  it('un segundo envío de la misma instancia se rechaza', () => {
    const { room } = makeRoom();
    const id = startAudit(room);
    room.enterDepartment(id, 'seguridad');
    const req = room.taskRequest(id, FIRST);
    if (!req.ok) throw new Error(req.error.code);
    const payload = { instanceId: req.data.instanceId, answers: [] };
    expect(room.taskSubmit(id, payload).ok).toBe(true);
    const again = room.taskSubmit(id, payload);
    expect(!again.ok && again.error.code).toBe('ALREADY_SUBMITTED');
  });

  it('una tarea enviada muy tarde anula las decisiones', () => {
    const { room, advance } = makeRoom();
    const id = startAudit(room);
    room.enterDepartment(id, 'seguridad');
    const req = room.taskRequest(id, FIRST);
    if (!req.ok) throw new Error(req.error.code);
    advance(200_000 + 5_000);
    const task = content.taskById.get(FIRST)!;
    const res = room.taskSubmit(id, {
      instanceId: req.data.instanceId,
      answers: req.data.evidences.map((e) => ({
        evidenceId: e.id,
        given: task.evidences.find((x) => x.id === e.id)!.answer,
        choice: null,
      })),
    });
    expect(res.ok && res.data.correctCount).toBe(0);
    expect(res.ok && res.data.timedOut).toBe(true);
    expect(res.ok && res.data.nc).toBe('major');
  });

  it('no se puede pedir tareas en pausa', () => {
    const { room } = makeRoom();
    const id = startAudit(room);
    room.enterDepartment(id, 'seguridad');
    room.facilitatorAction('pause');
    const res = room.taskRequest(id, FIRST);
    expect(!res.ok && res.error.code).toBe('GAME_PAUSED');
  });

  it('la pausa congela el reloj de la auditoría y de la tarea', () => {
    const { room, advance } = makeRoom();
    const id = startAudit(room);
    room.enterDepartment(id, 'seguridad');
    const req = room.taskRequest(id, FIRST);
    if (!req.ok) throw new Error(req.error.code);
    advance(10_000);
    room.facilitatorAction('pause');
    const remainingAtPause = room.matchRemainingMs();
    advance(5 * 60_000);
    expect(room.matchRemainingMs()).toBe(remainingAtPause);
    room.facilitatorAction('resume');
    expect(room.matchRemainingMs()).toBe(remainingAtPause);
    expect(room.openInstance(id)!.remainingMs).toBe(190_000);
  });
});

describe('Room: investigar registros', () => {
  function open(room: Room, id: string): TaskInstancePublic {
    room.enterDepartment(id, 'seguridad');
    const req = room.taskRequest(id, FIRST);
    if (!req.ok) throw new Error(req.error.code);
    return req.data;
  }

  it(
    'se pueden abrir solo %s registros por caso y reabrir uno no gasta otra consulta'.replace(
      '%s',
      String(RECORD_QUERY_LIMIT),
    ),
    () => {
      const { room } = makeRoom();
      const id = startAudit(room);
      const inst = open(room, id);
      const ev = inst.evidences[0]!;
      const ask = (recordId: string) =>
        room.inspectRecord(id, { instanceId: inst.instanceId, evidenceId: ev.id, recordId });
      const a = ask(ev.records[0]!.id);
      expect(a.ok && a.data.queriesLeft).toBe(RECORD_QUERY_LIMIT - 1);
      const b = ask(ev.records[1]!.id);
      expect(b.ok && b.data.queriesLeft).toBe(0);
      expect(ask(ev.records[2]!.id).ok).toBe(false);
      const again = ask(ev.records[0]!.id);
      expect(again.ok && again.data.detail).toBeTruthy();
      // El límite es por caso: en el otro caso hay consultas nuevas.
      const other = inst.evidences[1]!;
      const o = room.inspectRecord(id, {
        instanceId: inst.instanceId,
        evidenceId: other.id,
        recordId: other.records[0]!.id,
      });
      expect(o.ok).toBe(true);
    },
  );

  it('rechaza registros de otros casos y de tareas ya entregadas', () => {
    const { room } = makeRoom();
    const id = startAudit(room);
    const inst = open(room, id);
    const ev = inst.evidences[0]!;
    const bogus = room.inspectRecord(id, {
      instanceId: inst.instanceId,
      evidenceId: ev.id,
      recordId: 'zzz',
    });
    expect(bogus.ok).toBe(false);
    room.taskSubmit(id, { instanceId: inst.instanceId, answers: [] });
    const late = room.inspectRecord(id, {
      instanceId: inst.instanceId,
      evidenceId: ev.id,
      recordId: ev.records[0]!.id,
    });
    expect(!late.ok && late.error.code).toBe('ALREADY_SUBMITTED');
  });
});

describe('Room: hallazgo de opción múltiple', () => {
  it('elegir el hallazgo correcto en casos bien decididos da los puntos de razonamiento', () => {
    const { room, advance } = makeRoom();
    const id = startAudit(room);
    const base = Math.round(100 * (1 + (0.5 * 190) / 200));
    const res = play(room, id, FIRST, right, () => advance(10_000), 'right');
    expect(res.reasoningMax).toBe(REASONING_POINTS * 1);
    expect(res.reasoningPoints).toBe(REASONING_POINTS);
    expect(res.points).toBe(base + REASONING_POINTS);
    expect(res.items.every((i) => i.findingOk && i.choice === i.finding)).toBe(true);
    expect(room.getPlayer(id)!.points).toBe(base + REASONING_POINTS);
  });

  it('acertar solo un hallazgo da la mitad de los puntos', () => {
    const { room } = makeRoom();
    const id = startAudit(room);
    const res = play(room, id, FIRST, right, undefined, (i) => (i === 0 ? 'right' : 'wrong'));
    expect(res.reasoningPoints).toBe(Math.round((REASONING_POINTS * 1) / 2));
    expect(res.items.map((i) => i.findingOk)).toEqual([true, false]);
    // Al fallar se muestra el correcto para aprender.
    expect(res.items[1]!.finding.length).toBeGreaterThan(20);
    expect(res.items[1]!.choice).not.toBe(res.items[1]!.finding);
  });

  it('un hallazgo correcto con la decisión equivocada no puntúa', () => {
    const { room } = makeRoom();
    const id = startAudit(room);
    const res = play(room, id, FIRST, (ev) => wrongOf(ev.answer), undefined, 'right');
    expect(res.reasoningPoints).toBe(0);
    expect(res.items.every((i) => !i.findingOk)).toBe(true);
  });

  it('una opción inventada no cuenta y la práctica no da puntos de razonamiento', () => {
    const { room } = makeRoom();
    const id = newPlayer(room);
    const req = room.practiceRequest(id);
    if (!req.ok) throw new Error(req.error.code);
    const done = room.practiceSubmit(id, {
      instanceId: req.data.instanceId,
      answers: req.data.evidences.map((e) => ({ evidenceId: e.id, given: null, choice: 'zzz' })),
    });
    expect(done.ok && done.data.reasoningPoints).toBe(0);
    room.facilitatorAction('start');
    const res = room.getPlayer(id)!;
    expect(res.points).toBe(0);
  });
});

describe('Room: no conformidades', () => {
  it('un error es menor y resta puntos; dos errores son mayor y no dan puntos', () => {
    const { room: roomA, advance: advA } = makeRoom();
    const a = startAudit(roomA);
    const minor = play(
      roomA,
      a,
      FIRST,
      (ev, i) => (i === 0 ? wrongOf(ev.answer) : ev.answer),
      () => advA(20_000),
    );
    expect(minor.nc).toBe('minor');
    const raw = Math.round(100 * 0.5 * (1 + (0.5 * 180) / 200));
    expect(minor.points).toBe(Math.max(0, raw - 25));
    expect(roomA.selfState(a)!.ncMinor).toBe(1);

    const { room: roomB } = makeRoom();
    const b = startAudit(roomB);
    const major = play(roomB, b, FIRST, (ev) => wrongOf(ev.answer));
    expect(major.nc).toBe('major');
    expect(major.points).toBe(0);
    expect(roomB.selfState(b)!.ncMajor).toBe(1);
  });

  it('el informe recoge las no conformidades por control, el dictamen y la medalla', () => {
    const { room } = makeRoom();
    const id = startAudit(room);
    play(room, id, FIRST, (ev) => wrongOf(ev.answer));
    room.facilitatorAction('end');
    const report = room.report!;
    expect(report.ncMajor).toBe(1);
    expect(report.ncByControl.find((c) => c.controlId === 'A.5.2')).toMatchObject({
      major: 1,
      tasks: 1,
    });
    expect(report.opinion).toBe('no_conforme');
    expect(report.medal).toBe('bronce');
    expect(report.summary.name).toBe('Ana');
  });
});

describe('Room: libertad de elección y tareas únicas', () => {
  it('se puede hacer cualquier tarea en cualquier orden, pero ninguna dos veces', () => {
    const { room } = makeRoom();
    const id = startAudit(room);
    const seg = tasksOf('seguridad');
    expect(seg).toHaveLength(5);
    // Se empieza por la última de la lista: no hay orden obligatorio.
    const last = seg[seg.length - 1]!;
    room.enterDepartment(id, 'seguridad');
    expect(room.cardsFor(id, 'seguridad').every((c) => c.status === 'available')).toBe(true);
    play(room, id, last.id);
    const cards = room.cardsFor(id, 'seguridad');
    expect(cards.find((c) => c.taskId === last.id)!.status).toBe('done');
    expect(cards.filter((c) => c.status === 'available')).toHaveLength(4);
    const repeat = room.taskRequest(id, last.id);
    expect(!repeat.ok && repeat.error.code).toBe('TASK_DONE');
    // Y se puede saltar a otro departamento sin terminar éste.
    play(room, id, tasksOf('gerencia')[3]!.id);
    expect(room.getPlayer(id)!.tasksCompleted).toBe(2);
  });

  it('el nivel sube a las 4 y a las 8 tareas', () => {
    const { room } = makeRoom();
    const id = startAudit(room);
    const all = DEPARTMENT_IDS.flatMap((d) => tasksOf(d));
    for (const t of all.slice(0, 4)) play(room, id, t.id);
    expect(room.getPlayer(id)!.level).toBe(2);
    for (const t of all.slice(4, 8)) play(room, id, t.id);
    expect(room.getPlayer(id)!.level).toBe(3);
    const next = all[8]!;
    room.enterDepartment(id, next.department);
    const req = room.taskRequest(id, next.id);
    expect(req.ok && req.data.evidences).toHaveLength(3); // nivel crítico: 3 casos
  });
});

describe('Room: fin de la auditoría', () => {
  it('termina por tiempo', () => {
    const { room, advance } = makeRoom();
    startAudit(room);
    advance(45 * 60_000 + 1);
    room.tick();
    expect(room.session.state).toBe('ENDED');
    expect(room.session.endReason).toBe('time');
    expect(room.report?.status).toBe('partial');
  });

  it('la meta es cubrir las 20 tareas y termina con medalla de oro si todo está bien', () => {
    const { room, advance } = makeRoom();
    const id = startAudit(room);
    expect(room.session.targetTotal).toBe(20);
    expect(room.session.targets).toEqual({
      tecnologia: 5,
      seguridad: 5,
      operaciones: 5,
      gerencia: 5,
    });
    for (const d of DEPARTMENT_IDS) {
      for (const t of tasksOf(d)) play(room, id, t.id, right, () => advance(3_000));
    }
    expect(room.session.state).toBe('ENDED');
    expect(room.session.endReason).toBe('complete');
    expect(room.report?.status).toBe('complete');
    expect(room.report?.opinion).toBe('conforme');
    expect(room.report?.medal).toBe('oro');
    expect(room.report?.totalTasks).toBe(20);
  });

  it('el docente o el propio jugador pueden terminar antes', () => {
    const { room } = makeRoom();
    startAudit(room);
    expect(room.facilitatorAction('end').ok).toBe(true);
    expect(room.report?.endReason).toBe('facilitator');
  });
});

describe('Room: incidente individual', () => {
  const goToIncident = (room: Room, advance: (ms: number) => void) => {
    advance(900_000);
    room.tick();
    expect(room.publicState().incident).not.toBeNull();
  };

  it('aparece a los 15 minutos y el jugador lo resuelve él solo', () => {
    const { room, advance } = makeRoom();
    const id = startAudit(room);
    goToIncident(room, advance);
    expect(room.publicState().incident?.needed).toBe(1);
    const events: string[] = [];
    room.on('incident:end', (p) => events.push(p.success ? 'ok' : 'fail'));
    const before = room.session.bonusTasks;
    const res = play(room, id, 'ope-incidente', right, () => advance(10_000));
    expect(res.kind).toBe('incident');
    expect(res.incident?.joined).toBe(true);
    expect(events).toEqual(['ok']);
    expect(room.session.bonusTasks).toBe(before + Math.round(0.03 * room.session.targetTotal));
    expect(room.getPlayer(id)!.points).toBeGreaterThanOrEqual(150);
    // El incidente no cuenta como tarea normal ni lleva no conformidad.
    expect(room.getPlayer(id)!.tasksCompleted).toBe(0);
    expect(res.nc).toBeUndefined();
    expect(room.publicState().incident).toBeNull();
  });

  it('solo se atiende una vez por evento y vence sin penalización', () => {
    const { room, advance } = makeRoom();
    const id = startAudit(room);
    goToIncident(room, advance);
    room.enterDepartment(id, 'operaciones');
    const req = room.taskRequest(id, 'ope-incidente');
    expect(req.ok).toBe(true);
    const bonus = room.session.bonusTasks;
    advance(121_000);
    room.tick();
    expect(room.publicState().incident).toBeNull();
    expect(room.session.bonusTasks).toBe(bonus);
    // La tarea abierta se cierra sola al pasar su límite y la tolerancia.
    advance(60_000);
    room.tick();
    const late = room.taskRequest(id, 'ope-incidente');
    expect(!late.ok).toBe(true);
    expect(room.session.incidents[0]!.success).toBe(false);
  });
});
