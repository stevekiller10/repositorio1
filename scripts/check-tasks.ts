// Valida uno o varios archivos de tareas sin necesitar el contenido completo (útil al escribirlos por partes):
//   npx tsx scripts/check-tasks.ts content/tasks/tec-01-autor-revisor.json content/tasks/tec-02-....json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  INCIDENT_DEPARTMENT,
  MIN_BANK_SIZE,
  controlsFileSchema,
  taskDefSchema,
} from '@auditas/shared';
import { checkEvidences } from '../server/src/content/loader';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('Indica al menos un archivo de tarea.');
  process.exit(2);
}

const controls = controlsFileSchema.parse(
  JSON.parse(fs.readFileSync(path.join(root, 'content', 'controls.json'), 'utf8')),
);
const known = new Set(controls.map((c) => c.id));

let failed = 0;
const seen = new Map<string, string>();
for (const file of files) {
  const name = path.basename(file);
  const errors: string[] = [];
  let data: unknown;
  try {
    data = JSON.parse(
      fs.readFileSync(file, 'utf8').replace(new RegExp('^' + String.fromCharCode(0xfeff)), ''),
    );
  } catch (err) {
    console.error(`✗ ${name}: JSON ilegible (${(err as Error).message})`);
    failed++;
    continue;
  }
  const parsed = taskDefSchema.safeParse(data);
  if (!parsed.success) {
    for (const i of parsed.error.issues)
      errors.push(`${i.path.map(String).join('.')} → ${i.message}`);
  } else {
    const task = parsed.data;
    const where = `tarea "${task.id}"`;
    for (const c of task.controlIds)
      if (!known.has(c)) errors.push(`${where}: el control ${c} no existe en controls.json`);
    if (task.evidences.length < MIN_BANK_SIZE)
      errors.push(`${where}: ${task.evidences.length} evidencias; mínimo ${MIN_BANK_SIZE}`);
    for (const level of [1, 2, 3] as const) {
      if (!task.evidences.some((e) => e.difficulty === level))
        errors.push(`${where}: falta una evidencia de dificultad ${level}`);
    }
    if (!task.isIncident && !task.isPractice && task.order === undefined)
      errors.push(`${where}: falta "order"`);
    if ((task.isIncident || task.isPractice) && task.order !== undefined)
      errors.push(`${where}: el incidente y la práctica no llevan "order"`);
    if (task.isIncident && task.department !== INCIDENT_DEPARTMENT)
      errors.push(`${where}: el incidente va en "${INCIDENT_DEPARTMENT}"`);
    checkEvidences(task, where, errors);
    for (const ev of task.evidences) {
      const prev = seen.get(ev.id);
      if (prev) errors.push(`${where}: id de evidencia "${ev.id}" repetido (también en ${prev})`);
      seen.set(ev.id, task.id);
      if (!ev.validated) errors.push(`${where}: la evidencia ${ev.id} tiene "validated": false`);
    }
  }
  if (errors.length > 0) {
    failed++;
    console.error(`✗ ${name}`);
    for (const e of errors) console.error(`    - ${e}`);
  } else {
    const t = parsed.success ? parsed.data : null;
    console.log(
      `✓ ${name} (${t?.template}, ${t?.evidences.length} evidencias, dificultades ${t?.evidences.map((e) => e.difficulty).join('')})`,
    );
  }
}
process.exit(failed > 0 ? 1 : 0);
