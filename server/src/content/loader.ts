import fs from 'node:fs';
import path from 'node:path';
import {
  INCIDENT_DEPARTMENT,
  MIN_BANK_SIZE,
  RECORD_QUERY_LIMIT,
  controlsFileSchema,
  departmentsFileSchema,
  npcsFileSchema,
  taskDefSchema,
} from '@auditas/shared';
import type {
  Catalog,
  ControlDef,
  DepartmentDef,
  Evidence,
  NpcDef,
  TaskDef,
} from '@auditas/shared';

export interface Content {
  departments: DepartmentDef[];
  controls: ControlDef[];
  npcs: NpcDef[];
  tasks: TaskDef[];
  taskById: Map<string, TaskDef>;
  controlById: Map<string, ControlDef>;
}

export interface LoadResult {
  content: Content | null;
  errors: string[];
  warnings: string[];
  /** Evidencias con validated:false (informativo; --strict las convierte en error). */
  unvalidated: number;
}

interface RawFiles {
  departments: unknown;
  controls: unknown;
  npcs: unknown;
  tasks: { file: string; data: unknown }[];
}

function readJson(file: string, errors: string[]): unknown {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch (err) {
    errors.push(`${path.basename(file)}: no se pudo leer el JSON (${(err as Error).message})`);
    return undefined;
  }
}

function zodMessages(file: string, issues: { path: PropertyKey[]; message: string }[]): string[] {
  return issues.map((i) => `${file}: ${i.path.map(String).join('.') || '(raíz)'} → ${i.message}`);
}

function readRaw(contentDir: string, errors: string[]): RawFiles {
  const tasksDir = path.join(contentDir, 'tasks');
  const taskFiles = fs.existsSync(tasksDir)
    ? fs
        .readdirSync(tasksDir)
        .filter((f) => f.endsWith('.json'))
        .sort()
    : [];
  if (taskFiles.length === 0) errors.push(`No hay archivos de tareas en ${tasksDir}`);
  return {
    departments: readJson(path.join(contentDir, 'departments.json'), errors),
    controls: readJson(path.join(contentDir, 'controls.json'), errors),
    npcs: readJson(path.join(contentDir, 'npcs.json'), errors),
    tasks: taskFiles.map((f) => ({ file: `tasks/${f}`, data: readJson(path.join(tasksDir, f), errors) })),
  };
}

const hasDuplicates = (ids: readonly string[]): boolean => new Set(ids).size !== ids.length;

/** Reglas de coherencia de los casos de una tarea. */
export function checkEvidences(task: TaskDef, where: string, errors: string[]): void {
  const bad = (ev: Evidence, msg: string) => errors.push(`${where}, evidencia ${ev.id}: ${msg}`);

  for (const ev of task.evidences) {
    if (hasDuplicates(ev.records.map((r) => r.id))) bad(ev, 'ids de registro repetidos');
    const options = [ev.finding, ...ev.distractors].map((t) => t.trim().toLowerCase());
    if (hasDuplicates(options)) bad(ev, 'las 4 opciones de hallazgo deben ser distintas');
    // El jugador puede consultar RECORD_QUERY_LIMIT registros: los clave deben caber en ese límite.
    const keys = ev.records.filter((r) => r.key).length;
    if (keys < 1) bad(ev, 'debe haber al menos un registro "key": true (el que aporta el hecho decisivo)');
    if (keys > RECORD_QUERY_LIMIT) {
      bad(ev, `hay ${keys} registros clave y solo se pueden consultar ${RECORD_QUERY_LIMIT}`);
    }
    if (ev.records.length <= RECORD_QUERY_LIMIT) {
      bad(ev, `necesita más de ${RECORD_QUERY_LIMIT} registros para que consultar sea una decisión`);
    }
  }

  if (new Set(task.evidences.map((e) => e.answer)).size < 2) {
    // Debe haber al menos dos respuestas distintas para que decidir tenga sentido.
    errors.push(`${where}: todas las evidencias tienen la misma respuesta`);
  }
}

/** Reglas de coherencia entre archivos (más allá de la forma de cada JSON). */
export function checkConsistency(content: Content, strict: boolean): { errors: string[]; unvalidated: number } {
  const errors: string[] = [];
  let unvalidated = 0;
  const seenEvidence = new Map<string, string>();
  const depIds = new Set(content.departments.map((d) => d.id));

  const dupes = (items: { id: string }[], label: string) => {
    const seen = new Set<string>();
    for (const it of items) {
      if (seen.has(it.id)) errors.push(`${label}: id duplicado "${it.id}"`);
      seen.add(it.id);
    }
  };
  dupes(content.departments, 'departments.json');
  dupes(content.controls, 'controls.json');
  dupes(content.npcs, 'npcs.json');
  dupes(content.tasks, 'tasks');

  for (const d of content.departments) {
    if (!content.npcs.some((n) => n.id === d.npcId)) {
      errors.push(`departments.json: el departamento "${d.id}" apunta al NPC inexistente "${d.npcId}"`);
    }
  }
  for (const c of content.controls) {
    if (!depIds.has(c.department)) errors.push(`controls.json: control ${c.id} con departamento inexistente`);
  }

  for (const task of content.tasks) {
    const where = `tarea "${task.id}"`;
    if (!depIds.has(task.department)) errors.push(`${where}: departamento inexistente`);
    for (const cid of task.controlIds) {
      if (!content.controlById.has(cid)) errors.push(`${where}: el control ${cid} no existe en controls.json`);
    }

    if (task.evidences.length < MIN_BANK_SIZE) {
      errors.push(`${where}: tiene ${task.evidences.length} evidencias; el mínimo es ${MIN_BANK_SIZE}`);
    }
    for (const level of [1, 2, 3] as const) {
      if (!task.evidences.some((e) => e.difficulty === level)) {
        errors.push(`${where}: falta al menos una evidencia de dificultad ${level}`);
      }
    }

    checkEvidences(task, where, errors);

    for (const ev of task.evidences) {
      const prev = seenEvidence.get(ev.id);
      if (prev) errors.push(`${where}: el id de evidencia "${ev.id}" ya existe en ${prev}`);
      else seenEvidence.set(ev.id, task.id);
      if (!ev.validated) unvalidated++;
    }
  }

  const incident = content.tasks.filter((t) => t.isIncident);
  if (incident.length === 0) errors.push('Falta una tarea con "isIncident": true');
  for (const t of incident) {
    if (t.department !== INCIDENT_DEPARTMENT) {
      errors.push(`tarea "${t.id}": el incidente debe estar en el departamento "${INCIDENT_DEPARTMENT}"`);
    }
  }
  if (!content.tasks.some((t) => t.isPractice)) errors.push('Falta una tarea con "isPractice": true');
  for (const d of content.departments) {
    const playable = content.tasks.filter((t) => t.department === d.id && !t.isIncident && !t.isPractice);
    if (playable.length === 0) errors.push(`El departamento "${d.id}" no tiene tareas jugables`);
  }
  if (strict && unvalidated > 0) {
    errors.push(`--strict: hay ${unvalidated} evidencias con "validated": false`);
  }
  return { errors, unvalidated };
}

/** "A.5.12" -> [5, 12], para ordenar los controles por sección y número. */
function controlKey(id: string): [number, number] {
  const [, section = '0', number = '0'] = id.split('.');
  return [Number(section), Number(number)];
}

/** Orden estable de las tareas, independiente del nombre de los archivos: por número de control. */
export function compareTasks(a: TaskDef, b: TaskDef): number {
  const [as = 0, an = 0] = controlKey(a.controlIds[0] ?? '');
  const [bs = 0, bn = 0] = controlKey(b.controlIds[0] ?? '');
  return as - bs || an - bn || a.id.localeCompare(b.id);
}

export function loadContent(contentDir: string, opts: { strict?: boolean } = {}): LoadResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const raw = readRaw(contentDir, errors);

  const departments = departmentsFileSchema.safeParse(raw.departments);
  const controls = controlsFileSchema.safeParse(raw.controls);
  const npcs = npcsFileSchema.safeParse(raw.npcs);
  if (raw.departments !== undefined && !departments.success) {
    errors.push(...zodMessages('departments.json', departments.error.issues));
  }
  if (raw.controls !== undefined && !controls.success) {
    errors.push(...zodMessages('controls.json', controls.error.issues));
  }
  if (raw.npcs !== undefined && !npcs.success) errors.push(...zodMessages('npcs.json', npcs.error.issues));

  const tasks: TaskDef[] = [];
  for (const t of raw.tasks) {
    if (t.data === undefined) continue;
    const parsed = taskDefSchema.safeParse(t.data);
    if (parsed.success) tasks.push(parsed.data);
    else errors.push(...zodMessages(t.file, parsed.error.issues));
  }

  if (!departments.success || !controls.success || !npcs.success || errors.length > 0) {
    return { content: null, errors, warnings, unvalidated: 0 };
  }

  tasks.sort(compareTasks);

  const content: Content = {
    departments: departments.data,
    controls: controls.data,
    npcs: npcs.data,
    tasks,
    taskById: new Map(tasks.map((t) => [t.id, t])),
    controlById: new Map(controls.data.map((c) => [c.id, c])),
  };
  const check = checkConsistency(content, opts.strict === true);
  errors.push(...check.errors);
  if (check.unvalidated > 0 && !opts.strict) {
    warnings.push(
      `${check.unvalidated} evidencias siguen con "validated": false (borrador pendiente de revisión del ingeniero).`,
    );
  }
  return { content: errors.length > 0 ? null : content, errors, warnings, unvalidated: check.unvalidated };
}

/** Catálogo que viaja al cliente: nunca incluye respuestas ni motivos. */
export function buildCatalog(content: Content): Catalog {
  return {
    departments: content.departments,
    controls: content.controls,
    npcs: content.npcs,
    tasks: content.tasks.map((t) => ({
      id: t.id,
      department: t.department,
      template: t.template,
      controlIds: t.controlIds,
      title: t.title,
      npcLine: t.npcLine,
      isIncident: t.isIncident === true,
      isPractice: t.isPractice === true,
    })),
  };
}

/** Carpeta raíz del proyecto (dos niveles sobre server/src o server/dist). */
export function projectRoot(fromDir: string): string {
  return path.resolve(fromDir, '..', '..');
}
