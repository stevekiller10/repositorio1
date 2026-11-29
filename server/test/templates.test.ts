import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { LEVELS, TEMPLATE_PROFILES } from '@auditas/shared';
import type { DepartmentId, Evidence, TaskInstancePublic, Template } from '@auditas/shared';
import { loadContent } from '../src/content/loader';
import type { Content } from '../src/content/loader';
import {
  describeAnswer,
  isCorrectAnswer,
  normalizeAnswer,
  presentEvidence,
} from '../src/game/answers';
import { levelParams } from '../src/game/levels';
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

/** Completa bien, y en orden, las tareas del departamento anteriores a `taskId`. */
function unlockBefore(room: Room, playerId: string, taskId: string): void {
  const target = content.taskById.get(taskId)!;
  const chain = content.tasks
    .filter((t) => t.department === target.department && !t.isIncident && !t.isPractice)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  for (const task of chain) {
    if (task.id === taskId) return;
    const req = room.taskRequest(playerId, task.id);
    if (!req.ok) throw new Error(`${task.id}: ${req.error.code}`);
    room.taskSubmit(playerId, {
      instanceId: req.data.instanceId,
      answers: req.data.evidences.map((e) => ({
        evidenceId: e.id,
        given: task.evidences.find((x) => x.id === e.id)!.answer,
      })),
    });
  }
}

const firstOf = (template: Template) =>
  content.tasks.find((t) => t.template === template && !t.isPractice && !t.isIncident)!;

describe('respuestas de las plantillas con varias partes', () => {
  it('matrix no depende del orden en que se asignaron las filas', () => {
    expect(isCorrectAnswer('matrix', 'b:A.8.2;a:A.5.15', 'a:A.5.15;b:A.8.2')).toBe(true);
    expect(isCorrectAnswer('matrix', 'a:A.8.2;b:A.5.15', 'a:A.5.15;b:A.8.2')).toBe(false);
    expect(isCorrectAnswer('matrix', 'a:A.5.15', 'a:A.5.15;b:A.8.2')).toBe(false);
  });

  it('table_review y hotspots comparan conjuntos (orden y repetidos no importan)', () => {
    for (const template of ['table_review', 'hotspots'] as const) {
      expect(isCorrectAnswer(template, 't3,t1', 't1,t3')).toBe(true);
      expect(isCorrectAnswer(template, 't1,t1,t3', 't1,t3')).toBe(true);
      expect(isCorrectAnswer(template, 't1', 't1,t3')).toBe(false);
      expect(isCorrectAnswer(template, 't1,t3,t4', 't1,t3')).toBe(false);
      expect(isCorrectAnswer(template, '', 't1,t3')).toBe(false); // ninguna marcada
    }
  });

  it('sequence exige el orden exacto', () => {
    expect(isCorrectAnswer('sequence', 'p1>p2>p3', 'p1>p2>p3')).toBe(true);
    expect(isCorrectAnswer('sequence', 'p2>p1>p3', 'p1>p2>p3')).toBe(false);
    expect(isCorrectAnswer('sequence', 'p1>p2', 'p1>p2>p3')).toBe(false);
  });

  it('una respuesta ausente nunca es correcta', () => {
    for (const template of [
      'classify',
      'matrix',
      'table_review',
      'hotspots',
      'sequence',
    ] as const) {
      expect(isCorrectAnswer(template, null, 'x')).toBe(false);
    }
  });

  it('normalizeAnswer ignora espacios sobrantes', () => {
    expect(normalizeAnswer('table_review', ' t2 , t1 ')).toBe('t1,t2');
    expect(normalizeAnswer('sequence', 'p1 > p2')).toBe('p1>p2');
  });
});

describe('lo que ve el jugador de cada evidencia', () => {
  const seeded = (seed: number) => {
    let s = seed;
    return () => {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    };
  };

  it('nunca incluye la respuesta ni el motivo', () => {
    for (const template of ['matrix', 'table_review', 'hotspots', 'sequence'] as const) {
      for (const ev of firstOf(template).evidences) {
        const json = JSON.stringify(presentEvidence(template, ev, seeded(5)));
        expect(json, `${ev.id}`).not.toContain(ev.why);
        expect(json, `${ev.id}`).not.toMatch(/"answer"|"why"|"validated"/);
      }
    }
  });

  it('mezcla los pasos de sequence y nunca los deja en el orden correcto', () => {
    for (const ev of firstOf('sequence').evidences) {
      for (let seed = 1; seed <= 25; seed++) {
        const shown = presentEvidence('sequence', ev, seeded(seed)).steps!;
        expect(shown.map((s) => s.id).sort()).toEqual(ev.steps!.map((s) => s.id).sort());
        expect(shown.map((s) => s.id).join('>')).not.toBe(ev.answer);
      }
    }
  });

  it('describe las respuestas con texto legible', () => {
    const seq = firstOf('sequence').evidences[0]!;
    expect(describeAnswer('sequence', seq, seq.answer)).toMatch(/^1\. .+\n2\. /);
    const tbl = firstOf('table_review').evidences[0]!;
    const firstCells = tbl.answer
      .split(',')
      .map((id) => tbl.table!.rows.find((r) => r.id === id)!.cells[0])
      .join(', ');
    expect(describeAnswer('table_review', tbl, tbl.answer)).toBe(firstCells);
    expect(describeAnswer('table_review', tbl, '')).toBe('Ninguna');
    const spots = firstOf('hotspots').evidences[0]!;
    const names = spots.answer
      .split(',')
      .map((id) => spots.spots!.find((s) => s.id === id)!.name)
      .join(', ');
    expect(describeAnswer('hotspots', spots, spots.answer)).toBe(names);
    const mx = firstOf('matrix').evidences[0]!;
    expect(describeAnswer('matrix', mx, mx.answer)).toContain(
      `→ ${mx.answer.split(';')[0]!.split(':')[1]}`,
    );
    expect(describeAnswer('classify', mx, 'conformidad')).toBeUndefined();
    expect(describeAnswer('matrix', mx, null)).toBe('Sin respuesta');
  });

  it('en matrix y recognize el jugador ve el nombre del control, no su número', () => {
    const name = (id: string) => content.controls.find((c) => c.id === id)!.title;
    const mx = firstOf('matrix').evidences[0]!;
    const first = mx.answer.split(';')[0]!.split(':')[1]!;
    const label = describeAnswer('matrix', mx, mx.answer, name)!;
    expect(label).toContain('→ ' + name(first));
    expect(label).not.toMatch(/\bA\.\d+\.\d+\b/);
    const rec = firstOf('recognize').evidences[0]!;
    expect(describeAnswer('recognize', rec, rec.answer, name)).toBe(name(rec.answer));
    expect(describeAnswer('recognize', rec, null, name)).toBe('Sin respuesta');
  });
});

describe('tiempo y cantidad de evidencias por plantilla', () => {
  it('las plantillas pesadas muestran menos evidencias y dan más tiempo', () => {
    expect(levelParams(1)).toEqual({ n: 3, seconds: 54 });
    expect(levelParams(1, 'matrix')).toEqual({ n: 2, seconds: 81 });
    expect(levelParams(2, 'table_review')).toEqual({ n: 2, seconds: 90 });
    expect(levelParams(3, 'hotspots')).toEqual({ n: 3, seconds: 84 });
    expect(levelParams(3, 'sequence')).toEqual({ n: 3, seconds: 78 });
  });

  it('siempre hay al menos una evidencia y cabe en el banco', () => {
    for (const template of Object.keys(TEMPLATE_PROFILES) as Template[]) {
      for (const level of [1, 2, 3] as const) {
        const { n, seconds } = levelParams(level, template);
        expect(n).toBeGreaterThanOrEqual(1);
        expect(n).toBeLessThanOrEqual(LEVELS[level].n);
        expect(seconds).toBeGreaterThanOrEqual(LEVELS[level].seconds);
      }
    }
  });
});

describe('partida con las plantillas nuevas', () => {
  function makeRoom() {
    let t = 9_000_000;
    const room = new Room(content, defaultRoomConfig({ now: () => t }));
    return { room, advance: (ms: number) => (t += ms) };
  }

  function start(room: Room, dept: DepartmentId) {
    const res = room.join('Jugadora');
    if (!res.ok) throw new Error(res.error.message);
    room.facilitatorAction('tutorial');
    room.facilitatorAction('start');
    room.enterDepartment(res.data.id, dept);
    return res.data.id;
  }

  const fullEvidence = (inst: TaskInstancePublic): Evidence[] => {
    const task = content.taskById.get(inst.taskId)!;
    return inst.evidences.map((e) => task.evidences.find((x) => x.id === e.id)!);
  };

  const cases: [Template, DepartmentId, string][] = [
    ['matrix', 'tecnologia', 'tec-05-laboratorio-pruebas'],
    ['table_review', 'tecnologia', 'tec-01-autor-revisor'],
    ['hotspots', 'seguridad', 'seg-03-sala-monitores'],
    ['sequence', 'gerencia', 'ger-03-requisitos-cliente'],
  ];

  for (const [template, dept, taskId] of cases) {
    it(`${template}: se juega, califica y da puntos`, () => {
      const { room, advance } = makeRoom();
      const id = start(room, dept);
      unlockBefore(room, id, taskId);
      const level = room.getPlayer(id)!.level;
      const doneBefore = room.session.completed[dept];
      const req = room.taskRequest(id, taskId);
      if (!req.ok) throw new Error(req.error.code);
      const inst = req.data;
      expect(inst.template).toBe(template);
      expect(inst.evidences).toHaveLength(levelParams(level, template).n);
      expect(inst.durationMs).toBe(levelParams(level, template).seconds * 1000);
      // La instancia no revela nada de las respuestas
      expect(JSON.stringify(inst)).not.toMatch(/"answer"|"why"|"validated"/);

      advance(25_000);
      const answers = fullEvidence(inst).map((e) => ({ evidenceId: e.id, given: e.answer }));
      const res = room.taskSubmit(id, { instanceId: inst.instanceId, answers });
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      expect(res.data.correctCount).toBe(inst.evidences.length);
      expect(res.data.points).toBeGreaterThan(100);
      expect(res.data.items.every((i) => i.answerLabel && i.givenLabel)).toBe(true);
      expect(room.session.completed[dept]).toBe(doneBefore + 1);
    });

    it(`${template}: una respuesta equivocada o vacía no suma aciertos`, () => {
      const { room } = makeRoom();
      const id = start(room, dept);
      unlockBefore(room, id, taskId);
      const req = room.taskRequest(id, taskId);
      if (!req.ok) throw new Error(req.error.code);
      const answers = req.data.evidences.map((e) => ({ evidenceId: e.id, given: '' }));
      const res = room.taskSubmit(id, { instanceId: req.data.instanceId, answers });
      expect(res.ok && res.data.correctCount).toBe(0);
      expect(res.ok && res.data.points).toBe(0);
      expect(res.ok && res.data.items[0]!.answerLabel).toBeTruthy();
    });
  }

  it('al reabrir la tarea (reconexión) los pasos siguen en el mismo orden mezclado', () => {
    const { room } = makeRoom();
    const id = start(room, 'gerencia');
    unlockBefore(room, id, 'ger-03-requisitos-cliente');
    const req = room.taskRequest(id, 'ger-03-requisitos-cliente');
    if (!req.ok) throw new Error(req.error.code);
    const again = room.openInstance(id)!;
    expect(again.evidences.map((e) => e.steps!.map((s) => s.id))).toEqual(
      req.data.evidences.map((e) => e.steps!.map((s) => s.id)),
    );
  });
});

describe('validación del contenido de las plantillas nuevas', () => {
  const realContent = contentDir;

  function cloneWith(file: string, mutate: (task: Record<string, unknown>) => void): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'auditas-tpl-'));
    tmpDirs.push(dir);
    fs.cpSync(realContent, dir, { recursive: true });
    const p = path.join(dir, 'tasks', file);
    const task = JSON.parse(fs.readFileSync(p, 'utf8')) as Record<string, unknown>;
    mutate(task);
    fs.writeFileSync(p, JSON.stringify(task, null, 2));
    return dir;
  }
  const evidences = (t: Record<string, unknown>) => t.evidences as Record<string, unknown>[];

  it('matrix: la respuesta debe asignar todas las filas a una opción válida', () => {
    const dir = cloneWith('tec-05-laboratorio-pruebas.json', (t) => {
      evidences(t)[0]!.answer = 'a:A.8.29;b:A.8.28'; // faltan las demás filas
      evidences(t)[1]!.answer = 'a:A.8.29;b:A.8.28;c:A.9.9'; // opción inexistente
    });
    const text = loadContent(dir).errors.join('\n');
    expect(text).toMatch(/no asigna la fila c/);
    expect(text).toMatch(/A\.9\.9, que no está en options/);
  });

  it('table_review: celdas y filas marcadas deben ser coherentes', () => {
    const dir = cloneWith('tec-01-autor-revisor.json', (t) => {
      const table = evidences(t)[0]!.table as { rows: { cells: string[] }[] };
      table.rows[0]!.cells.pop();
      const rows = (evidences(t)[1]!.table as { rows: { id: string }[] }).rows;
      evidences(t)[1]!.answer = rows.map((r) => r.id).join(','); // todas marcadas
      evidences(t)[2]!.answer = 't9'; // fila inexistente
    });
    const text = loadContent(dir).errors.join('\n');
    expect(text).toMatch(/celdas y hay \d columnas/);
    expect(text).toMatch(/no pueden ser problema todas las filas/);
    expect(text).toMatch(/"t9", que no existe en las filas/);
  });

  it('hotspots: debe haber objetos marcados y la respuesta debe existir en la escena', () => {
    const dir = cloneWith('seg-03-sala-monitores.json', (t) => {
      evidences(t)[0]!.answer = 's9';
    });
    expect(loadContent(dir).errors.join('\n')).toMatch(/"s9", que no existe en los objetos/);
  });

  it('sequence: la respuesta debe ser el orden de steps', () => {
    const dir = cloneWith('ger-03-requisitos-cliente.json', (t) => {
      evidences(t)[0]!.answer = 'p2>p1>p3>p4';
    });
    expect(loadContent(dir).errors.join('\n')).toMatch(/ids de "steps" en orden/);
  });

  it('una plantilla no admite campos de otra', () => {
    const dir = cloneWith('ger-03-requisitos-cliente.json', (t) => {
      evidences(t)[0]!.options = ['A.5.1', 'A.5.4'];
    });
    expect(loadContent(dir).errors.join('\n')).toMatch(
      /"options" no aplica a la plantilla sequence/,
    );
  });
});

describe('Excel con las plantillas nuevas', () => {
  it('la hoja Detalle muestra la respuesta en texto legible, no codificada', async () => {
    let t = 12_000_000;
    const room = new Room(content, defaultRoomConfig({ now: () => t }));
    const joined = room.join('Jugadora');
    if (!joined.ok) throw new Error(joined.error.message);
    const id = joined.data.id;
    room.facilitatorAction('tutorial');
    room.facilitatorAction('start');
    room.enterDepartment(id, 'gerencia');
    unlockBefore(room, id, 'ger-03-requisitos-cliente');
    const req = room.taskRequest(id, 'ger-03-requisitos-cliente');
    if (!req.ok) throw new Error(req.error.code);
    t += 20_000;
    const task = content.taskById.get('ger-03-requisitos-cliente')!;
    room.taskSubmit(id, {
      instanceId: req.data.instanceId,
      answers: req.data.evidences.map((e) => ({
        evidenceId: e.id,
        given: task.evidences.find((x) => x.id === e.id)!.answer,
      })),
    });
    room.facilitatorAction('end');

    const { buildWorkbook } = await import('../src/export/excel');
    const wb = await buildWorkbook(
      { report: room.report!, players: [...room.session.players.values()], content },
      'all',
    );
    const rows = wb.getWorksheet('Detalle')!;
    let row = 2;
    while (rows.getRow(row).getCell(5).value !== 'Ordenar' && row < rows.rowCount) row++;
    const given = String(rows.getRow(row).getCell(9).value);
    const correct = String(rows.getRow(row).getCell(10).value);
    expect(rows.getRow(row).getCell(5).value).toBe('Ordenar');
    expect(given).toMatch(/^1\. .+\n2\. /);
    expect(given).not.toContain('>');
    expect(correct).toBe(given);
    expect(rows.getRow(row).getCell(11).value).toBe('Sí');
  });
});
