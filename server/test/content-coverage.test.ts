import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { TEMPLATES } from '@auditas/shared';
import { loadContent } from '../src/content/loader';
import type { Content } from '../src/content/loader';
import { drawEvidences } from '../src/game/draw';
import { levelParams } from '../src/game/levels';

// Los 20 controles del caso SERRANEXO, en el orden de la cadena de cada departamento.
const SCOPE: Record<string, string[]> = {
  tecnologia: ['A.5.3', 'A.8.4', 'A.8.25', 'A.8.28', 'A.8.29'],
  seguridad: ['A.5.2', 'A.5.15', 'A.8.16', 'A.6.3', 'A.8.34'],
  operaciones: ['A.5.37', 'A.8.9', 'A.8.15', 'A.8.31', 'A.8.32'],
  gerencia: ['A.5.1', 'A.5.4', 'A.5.31', 'A.5.36', 'A.5.35'],
};

let content: Content;
beforeAll(() => {
  content = loadContent(path.resolve(__dirname, '..', '..', 'content')).content!;
});

const playable = () => content.tasks.filter((t) => !t.isIncident && !t.isPractice);

describe('contenido: SERRANEXO, 20 controles en 4 departamentos', () => {
  it('hay 4 departamentos y cada control está en el suyo', () => {
    expect(content.departments.map((d) => d.id).sort()).toEqual(Object.keys(SCOPE).sort());
    for (const [dept, ids] of Object.entries(SCOPE)) {
      for (const id of ids) {
        const control = content.controlById.get(id);
        expect(control, `falta el control ${id}`).toBeDefined();
        expect(control!.department).toBe(dept);
      }
    }
    expect(content.controls).toHaveLength(20);
  });

  it('cada departamento tiene una cadena de 5 tareas y la tarea k trabaja el control k', () => {
    for (const [dept, ids] of Object.entries(SCOPE)) {
      const chain = playable()
        .filter((t) => t.department === dept)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      expect(
        chain.map((t) => t.order),
        dept,
      ).toEqual([1, 2, 3, 4, 5]);
      expect(
        chain.map((t) => t.controlIds[0]),
        dept,
      ).toEqual(ids);
    }
  });

  it('cada control es el principal de exactamente una tarea', () => {
    const principal = playable().map((t) => t.controlIds[0]);
    expect(new Set(principal).size).toBe(20);
  });

  it('el incidente está en Operaciones, la práctica existe y ninguno lleva orden', () => {
    const incident = content.tasks.find((t) => t.isIncident);
    expect(incident?.department).toBe('operaciones');
    expect(incident?.controlIds).toEqual(['A.8.32']);
    expect(incident?.order).toBeUndefined();
    const practice = content.tasks.find((t) => t.isPractice);
    expect(practice).toBeDefined();
    expect(practice?.order).toBeUndefined();
  });

  it('se usan las 6 plantillas', () => {
    const used = new Set(playable().map((t) => t.template));
    for (const template of TEMPLATES) expect(used.has(template), template).toBe(true);
  });

  it('los bancos de clasificar mezclan respuestas y todos se pueden sortear en todos los niveles', () => {
    const rng = () => 0.37;
    for (const task of content.tasks.filter((t) => !t.isPractice)) {
      if (task.template === 'classify') {
        expect(new Set(task.evidences.map((e) => e.answer)).size, task.id).toBeGreaterThanOrEqual(
          2,
        );
      }
      for (const level of [1, 2, 3] as const) {
        const { n } = levelParams(level, task.template);
        const out = drawEvidences({ bank: task.evidences, level, count: n, seen: new Set(), rng });
        expect(out, `${task.id} nivel ${level}`).toHaveLength(n);
        expect(new Set(out.map((e) => e.id)).size).toBe(n);
      }
    }
  });

  it('todas las evidencias están validadas y las tareas tienen su voz de NPC', () => {
    for (const task of content.tasks) {
      expect(task.npcLine, task.id).toBeTruthy();
      for (const ev of task.evidences) expect(ev.validated, ev.id).toBe(true);
    }
  });
});
