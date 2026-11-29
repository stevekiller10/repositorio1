import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadContent } from '../src/content/loader';

const realContent = path.resolve(__dirname, '..', '..', 'content');
const tmpDirs: string[] = [];

function cloneContent(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'auditas-content-'));
  tmpDirs.push(dir);
  fs.cpSync(realContent, dir, { recursive: true });
  return dir;
}

function editTask(
  dir: string,
  file: string,
  mutate: (task: Record<string, unknown>) => void,
): void {
  const p = path.join(dir, 'tasks', file);
  const task = JSON.parse(fs.readFileSync(p, 'utf8')) as Record<string, unknown>;
  mutate(task);
  fs.writeFileSync(p, JSON.stringify(task, null, 2));
}

afterEach(() => {
  while (tmpDirs.length) fs.rmSync(tmpDirs.pop()!, { recursive: true, force: true });
});

describe('loader', () => {
  it('carga el contenido real sin errores', () => {
    const res = loadContent(realContent);
    expect(res.errors).toEqual([]);
    expect(res.content).not.toBeNull();
  });

  it('el contenido real pasa el modo estricto (todo validado)', () => {
    const res = loadContent(realContent, { strict: true });
    expect(res.errors).toEqual([]);
    expect(res.unvalidated).toBe(0);
  });

  it('falla en modo estricto si hay evidencias sin validar', () => {
    const dir = cloneContent();
    editTask(dir, 'ger-01-tablon-politicas.json', (t) => {
      (t.evidences as { validated: boolean }[])[0]!.validated = false;
    });
    const res = loadContent(dir, { strict: true });
    expect(res.content).toBeNull();
    expect(res.errors.join('\n')).toMatch(/validated/);
  });

  it('falla con ids de evidencia repetidos', () => {
    const dir = cloneContent();
    editTask(dir, 'ger-01-tablon-politicas.json', (t) => {
      const evs = t.evidences as { id: string }[];
      evs[1]!.id = evs[0]!.id;
    });
    const res = loadContent(dir);
    expect(res.content).toBeNull();
    expect(res.errors.join('\n')).toMatch(/ya existe|duplicad/);
  });

  it('falla con un banco de menos de 4 casos', () => {
    const dir = cloneContent();
    editTask(dir, 'ger-01-tablon-politicas.json', (t) => {
      (t.evidences as unknown[]).splice(3); // deja 3
    });
    const res = loadContent(dir);
    expect(res.content).toBeNull();
    expect(res.errors.join('\n')).toMatch(/mínimo es 4/);
  });

  it('falla si falta un nivel de dificultad', () => {
    const dir = cloneContent();
    editTask(dir, 'ger-01-tablon-politicas.json', (t) => {
      for (const e of t.evidences as { difficulty: number }[])
        if (e.difficulty === 3) e.difficulty = 2;
    });
    const res = loadContent(dir);
    expect(res.errors.join('\n')).toMatch(/dificultad 3/);
  });

  it('falla si la decisión no es una de las tres respuestas', () => {
    const dir = cloneContent();
    editTask(dir, 'ger-01-tablon-politicas.json', (t) => {
      (t.evidences as { answer: string }[])[0]!.answer = 'quizas';
    });
    const res = loadContent(dir);
    expect(res.content).toBeNull();
    expect(res.errors.join(' | ')).toMatch(/answer/);
  });

  it('falla si un caso no tiene registro clave o tiene más de los que se pueden consultar', () => {
    const dir = cloneContent();
    editTask(dir, 'ger-01-tablon-politicas.json', (t) => {
      const evs = t.evidences as { records: { key?: boolean }[] }[];
      for (const r of evs[0]!.records) delete r.key; // sin ningún registro clave
      for (const r of evs[1]!.records) r.key = true; // todos clave
    });
    const res = loadContent(dir);
    expect(res.content).toBeNull();
    const text = res.errors.join(' | ');
    expect(text).toMatch(/al menos un registro "key"/);
    expect(text).toMatch(/registros clave y solo se pueden consultar/);
  });

  it('falla si un caso tiene pocos registros para que investigar sea una decisión', () => {
    const dir = cloneContent();
    editTask(dir, 'ger-01-tablon-politicas.json', (t) => {
      const evs = t.evidences as { records: unknown[] }[];
      evs[0]!.records = evs[0]!.records.slice(0, 2);
    });
    expect(loadContent(dir).errors.join(' | ')).toMatch(/necesita más de 2 registros/);
  });

  it('rechaza los campos de las plantillas antiguas', () => {
    const dir = cloneContent();
    editTask(dir, 'ger-01-tablon-politicas.json', (t) => {
      (t.evidences as Record<string, unknown>[])[0]!.options = ['A.5.1', 'A.5.4'];
      t.order = 2;
    });
    const res = loadContent(dir);
    expect(res.content).toBeNull();
    expect(res.errors.join(' | ')).toMatch(/options|order/);
  });

  it('falla si el incidente no está en el departamento de los incidentes', () => {
    const dir = cloneContent();
    editTask(dir, 'ope-incidente.json', (task) => {
      task.department = 'gerencia';
    });
    const res = loadContent(dir);
    expect(res.errors.join(' | ')).toMatch(/el incidente debe estar en el departamento/);
  });

  it('falla con un control inexistente', () => {
    const dir = cloneContent();
    editTask(dir, 'ger-01-tablon-politicas.json', (t) => {
      t.controlIds = ['A.1.1'];
    });
    const res = loadContent(dir);
    expect(res.errors.join('\n')).toMatch(/A\.1\.1 no existe/);
  });
});
