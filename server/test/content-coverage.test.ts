import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { RECORD_QUERY_LIMIT } from '@auditas/shared';
import { loadContent } from '../src/content/loader';
import type { Content } from '../src/content/loader';
import { drawEvidences } from '../src/game/draw';
import { levelParams } from '../src/game/levels';

// Los 20 controles del caso SERRANEXO, por departamento.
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

  it('cada departamento tiene 5 tareas, una por control, cada una de un solo control', () => {
    for (const [dept, ids] of Object.entries(SCOPE)) {
      const tasks = playable().filter((t) => t.department === dept);
      expect(tasks.map((t) => t.controlIds).sort(), dept).toEqual(ids.map((id) => [id]).sort());
    }
  });

  it('el incidente está en Operaciones, la práctica existe y todas las tareas son casos', () => {
    const incident = content.tasks.find((t) => t.isIncident);
    expect(incident?.department).toBe('operaciones');
    expect(incident?.controlIds).toEqual(['A.8.32']);
    expect(content.tasks.find((t) => t.isPractice)).toBeDefined();
    expect(content.tasks.every((t) => t.template === 'case')).toBe(true);
  });

  it('cada caso tiene registros para investigar y 4 hallazgos distintos', () => {
    for (const task of content.tasks) {
      expect(task.npcLine, task.id).toBeTruthy();
      for (const ev of task.evidences) {
        expect(ev.validated, ev.id).toBe(true);
        expect(ev.records.length, ev.id).toBeGreaterThan(RECORD_QUERY_LIMIT);
        const keys = ev.records.filter((r) => r.key).length;
        expect(keys, ev.id).toBeGreaterThanOrEqual(1);
        expect(keys, ev.id).toBeLessThanOrEqual(RECORD_QUERY_LIMIT);
        expect(new Set([ev.finding, ...ev.distractors]).size, ev.id).toBe(4);
        expect(ev.finding.length, ev.id).toBeGreaterThan(30);
        expect(ev.text.length, ev.id).toBeLessThanOrEqual(220);
      }
    }
  });

  it('cada banco mezcla decisiones y se puede sortear en todos los niveles', () => {
    const rng = () => 0.37;
    for (const task of content.tasks.filter((t) => !t.isPractice)) {
      expect(new Set(task.evidences.map((e) => e.answer)).size, task.id).toBeGreaterThanOrEqual(2);
      for (const level of [1, 2, 3] as const) {
        const { n } = levelParams(level);
        const out = drawEvidences({ bank: task.evidences, level, count: n, seen: new Set(), rng });
        expect(out, `${task.id} nivel ${level}`).toHaveLength(n);
        expect(new Set(out.map((e) => e.id)).size).toBe(n);
      }
    }
  });

  it('la mezcla global de decisiones es equilibrada', () => {
    const all = playable().flatMap((t) => t.evidences.map((e) => e.answer));
    const share = (a: string) => all.filter((x) => x === a).length / all.length;
    expect(share('conformidad')).toBeGreaterThan(0.25);
    expect(share('no_conformidad')).toBeGreaterThan(0.25);
  });
});
