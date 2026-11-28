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
    editTask(dir, 'ges-a51-politica.json', (t) => {
      (t.evidences as { validated: boolean }[])[0]!.validated = false;
    });
    const res = loadContent(dir, { strict: true });
    expect(res.content).toBeNull();
    expect(res.errors.join('\n')).toMatch(/validated/);
  });

  it('falla con ids de evidencia repetidos', () => {
    const dir = cloneContent();
    editTask(dir, 'ges-a51-politica.json', (t) => {
      const evs = t.evidences as { id: string }[];
      evs[1]!.id = evs[0]!.id;
    });
    const res = loadContent(dir);
    expect(res.content).toBeNull();
    expect(res.errors.join('\n')).toMatch(/ya existe|duplicad/);
  });

  it('falla con un banco de menos de 8 evidencias', () => {
    const dir = cloneContent();
    editTask(dir, 'ges-a51-politica.json', (t) => {
      (t.evidences as unknown[]).pop();
    });
    const res = loadContent(dir);
    expect(res.content).toBeNull();
    expect(res.errors.join('\n')).toMatch(/mínimo es 8/);
  });

  it('falla si falta un nivel de dificultad', () => {
    const dir = cloneContent();
    editTask(dir, 'ges-a51-politica.json', (t) => {
      for (const e of t.evidences as { difficulty: number }[])
        if (e.difficulty === 3) e.difficulty = 2;
    });
    const res = loadContent(dir);
    expect(res.errors.join('\n')).toMatch(/dificultad 3/);
  });

  it('falla si la respuesta no pertenece a las categorías u opciones', () => {
    const dir = cloneContent();
    editTask(dir, 'ges-a51-politica.json', (t) => {
      (t.evidences as { answer: string }[])[0]!.answer = 'quizas';
    });
    editTask(dir, 'ges-reconocer.json', (t) => {
      (t.evidences as { answer: string }[])[0]!.answer = 'A.9.9';
    });
    const res = loadContent(dir);
    expect(res.content).toBeNull();
    const text = res.errors.join('\n');
    expect(text).toMatch(/no está en categories/);
    expect(text).toMatch(/no está en options/);
  });

  it('falla con un control inexistente', () => {
    const dir = cloneContent();
    editTask(dir, 'ges-a51-politica.json', (t) => {
      t.controlIds = ['A.1.1'];
    });
    const res = loadContent(dir);
    expect(res.errors.join('\n')).toMatch(/A\.1\.1 no existe/);
  });
});
