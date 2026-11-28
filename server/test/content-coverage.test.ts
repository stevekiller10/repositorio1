import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContent } from '../src/content/loader';
import type { Content } from '../src/content/loader';
import { drawEvidences } from '../src/game/draw';

// Los 27 controles del alcance completo (02_GAME_DESIGN.md §9.1)
const SCOPE: Record<string, string[]> = {
  gestion: [
    'A.5.1',
    'A.5.9',
    'A.5.12',
    'A.5.19',
    'A.5.20',
    'A.5.34',
    'A.5.36',
    'A.6.1',
    'A.6.3',
    'A.6.5',
    'A.6.6',
  ],
  instalaciones: ['A.7.2', 'A.7.4', 'A.7.7', 'A.7.10', 'A.7.14'],
  tecnologia: [
    'A.5.15',
    'A.5.24',
    'A.5.26',
    'A.8.2',
    'A.8.5',
    'A.8.7',
    'A.8.8',
    'A.8.13',
    'A.8.15',
    'A.8.28',
    'A.8.32',
  ],
};

let content: Content;
beforeAll(() => {
  content = loadContent(path.resolve(__dirname, '..', '..', 'content')).content!;
});

describe('contenido: alcance completo de 27 controles', () => {
  it('cada control del alcance existe en su departamento', () => {
    for (const [dept, ids] of Object.entries(SCOPE)) {
      for (const id of ids) {
        const control = content.controlById.get(id);
        expect(control, `falta el control ${id}`).toBeDefined();
        expect(control!.department).toBe(dept);
      }
    }
    expect(content.controls).toHaveLength(27);
  });

  it('cada control (salvo el del incidente) tiene una tarea de clasificar con su banco', () => {
    for (const ids of Object.values(SCOPE)) {
      for (const id of ids) {
        if (id === 'A.5.26') continue; // se juega como evento de incidente
        const task = content.tasks.find(
          (t) =>
            t.template === 'classify' &&
            !t.isPractice &&
            !t.isIncident &&
            t.controlIds.includes(id),
        );
        expect(task, `ningún banco para ${id}`).toBeDefined();
      }
    }
    const incident = content.tasks.find((t) => t.isIncident);
    expect(incident?.controlIds).toEqual(['A.5.26']);
  });

  it('cada banco de clasificar mezcla las tres respuestas y se puede sortear en todos los niveles', () => {
    const rng = () => 0.37;
    for (const task of content.tasks.filter((t) => t.template === 'classify' && !t.isPractice)) {
      const answers = new Set(task.evidences.map((e) => e.answer));
      expect(answers.has('conformidad'), task.id).toBe(true);
      expect(answers.has('no_conformidad'), task.id).toBe(true);
      expect(answers.has('no_aplica'), task.id).toBe(true);
      for (const [level, n] of [
        [1, 3],
        [2, 4],
        [3, 5],
      ] as const) {
        const out = drawEvidences({ bank: task.evidences, level, count: n, seen: new Set(), rng });
        expect(out, `${task.id} nivel ${level}`).toHaveLength(n);
        expect(new Set(out.map((e) => e.id)).size).toBe(n);
      }
    }
  });

  it('las tareas quedan ordenadas por control y las de reconocer al final', () => {
    const gestion = content.tasks.filter((t) => t.department === 'gestion' && !t.isPractice);
    // Las plantillas especiales van entre las de clasificar y las de reconocer.
    const specialIdx = gestion.findIndex((t) => t.template !== 'classify');
    expect(gestion.slice(specialIdx).map((t) => t.template)).toEqual([
      'sequence',
      'recognize',
      'recognize',
    ]);
    const firstRecognize = gestion.findIndex((t) => t.template === 'recognize');
    expect(gestion.slice(firstRecognize).every((t) => t.template === 'recognize')).toBe(true);
    const order = gestion.slice(0, specialIdx).map((t) => t.controlIds[0]);
    expect(order).toEqual([
      'A.5.1',
      'A.5.9',
      'A.5.12',
      'A.5.19',
      'A.5.34',
      'A.5.36',
      'A.6.1',
      'A.6.3',
      'A.6.5',
      'A.6.6',
    ]);
  });

  it('las tareas de reconocer solo ofrecen controles de su departamento', () => {
    for (const task of content.tasks.filter((t) => t.template === 'recognize')) {
      for (const id of task.controlIds) {
        expect(content.controlById.get(id)!.department, `${task.id} ${id}`).toBe(task.department);
      }
    }
  });
});
