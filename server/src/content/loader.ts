import fs from 'node:fs';
import path from 'node:path';
import {
  INCIDENT_DEPARTMENT,
  MIN_BANK_SIZE,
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

const splitIds = (value: string, sep: string): string[] =>
  value
    .split(sep)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

const EXTRA_FIELDS = ['options', 'rows', 'table', 'spots', 'steps'] as const;
const ALLOWED_EXTRAS: Record<TaskDef['template'], readonly (typeof EXTRA_FIELDS)[number][]> = {
  classify: [],
  recognize: ['options'],
  matrix: ['options', 'rows'],
  table_review: ['table'],
  hotspots: ['spots'],
  sequence: ['steps'],
};

const hasDuplicates = (ids: readonly string[]): boolean => new Set(ids).size !== ids.length;

/**
 * Códigos y nomenclaturas que el jugador no debe tener que descifrar con poco tiempo: números de ticket,
 * cuentas (dev-07), versiones (v3.2.0), huellas, códigos de activo o riesgo y números de control.
 * Las opciones de `recognize` y `matrix` siguen siendo ids de control en los datos, pero el juego muestra su nombre.
 */
const TECH_CODES: { re: RegExp; name: string }[] = [
  { re: /\b[A-Z]{1,5}-\d{1,4}\b/, name: 'código de ticket, activo o riesgo (CHG-101, ACT-06, R-02)' },
  { re: /\b[a-z]{2,5}-\d{1,3}\b/, name: 'cuenta o equipo con número (dev-07, rev-01)' },
  { re: /\bv\d+(\.\d+)+\b/i, name: 'número de versión (v3.2.0)' },
  { re: /\bA\.\d{1,2}\.\d{1,2}\b/, name: 'número de control (A.8.28): usa su nombre' },
  {
    re: /\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{6,}\b/,
    name: 'huella o código hexadecimal',
  },
];

/** Todo lo que el jugador lee en una evidencia (enunciado, filas, celdas, objetos, pasos y motivo). */
function visibleTexts(ev: Evidence): string[] {
  return [
    ev.text,
    ev.why,
    ...(ev.rows ?? []).map((r) => r.label),
    ...(ev.table ? [...ev.table.columns, ...ev.table.rows.flatMap((r) => r.cells)] : []),
    ...(ev.spots ?? []).flatMap((sp) => [sp.name, sp.detail]),
    ...(ev.steps ?? []).map((st) => st.label),
  ];
}
/** Reglas de coherencia de las evidencias de una tarea, según su plantilla. */
export function checkEvidences(task: TaskDef, where: string, errors: string[]): void {
  const bad = (ev: Evidence, msg: string) => errors.push(`${where}, evidencia ${ev.id}: ${msg}`);

  if (task.template !== 'classify' && task.categories) {
    errors.push(`${where}: "categories" solo aplica a la plantilla classify`);
  }

  for (const ev of task.evidences) {
    for (const key of EXTRA_FIELDS) {
      if (ev[key] && !ALLOWED_EXTRAS[task.template].includes(key)) {
        bad(ev, `"${key}" no aplica a la plantilla ${task.template}`);
      }
    }
    // Con varios controles en la tarea, cada evidencia dice a cuál pertenece (estadísticas por control).
    if (task.template !== 'recognize') {
      if (ev.controlId && !task.controlIds.includes(ev.controlId)) {
        bad(ev, `controlId ${ev.controlId} no pertenece a la tarea`);
      }
      if (task.controlIds.length > 1 && !ev.controlId) {
        bad(ev, 'falta "controlId" (la tarea tiene varios controles)');
      }
    }

    // Un solo aviso por evidencia, con todos los códigos encontrados.
    const found = new Set<string>();
    for (const text of visibleTexts(ev)) {
      for (const code of TECH_CODES) {
        const m = code.re.exec(text);
        if (m) found.add(`"${m[0]}" (${code.name})`);
      }
    }
    if (found.size > 0) {
      bad(ev, `usa descripciones claras en lugar de códigos: ${[...found].join('; ')}`);
    }

    switch (task.template) {
      case 'classify': {
        const cats = task.categories as string[] | undefined;
        if (!cats) break;
        if (!cats.includes(ev.answer)) bad(ev, `la respuesta "${ev.answer}" no está en categories`);
        break;
      }
      case 'recognize': {
        if (!ev.options) {
          bad(ev, 'una tarea recognize necesita "options"');
          break;
        }
        if (!ev.options.includes(ev.answer)) bad(ev, `la respuesta "${ev.answer}" no está en options`);
        for (const o of ev.options) {
          if (!task.controlIds.includes(o)) bad(ev, `la opción ${o} no está en controlIds de la tarea`);
        }
        if (hasDuplicates(ev.options)) bad(ev, 'opciones repetidas');
        break;
      }
      case 'matrix': {
        if (!ev.options || !ev.rows) {
          bad(ev, 'una tarea matrix necesita "options" (controles) y "rows" (situaciones)');
          break;
        }
        for (const o of ev.options) {
          if (!task.controlIds.includes(o)) bad(ev, `la opción ${o} no está en controlIds de la tarea`);
        }
        if (hasDuplicates(ev.options)) bad(ev, 'opciones repetidas');
        const rowIds = ev.rows.map((r) => r.id);
        if (hasDuplicates(rowIds)) bad(ev, 'ids de fila repetidos');
        const assigned = new Map<string, string>();
        for (const pair of splitIds(ev.answer, ';')) {
          const [row = '', option = ''] = pair.split(':');
          if (assigned.has(row.trim())) bad(ev, `la fila ${row} aparece dos veces en la respuesta`);
          assigned.set(row.trim(), option.trim());
        }
        for (const id of rowIds) {
          const option = assigned.get(id);
          if (option === undefined) bad(ev, `la respuesta no asigna la fila ${id}`);
          else if (!ev.options.includes(option)) bad(ev, `la fila ${id} apunta a ${option}, que no está en options`);
        }
        for (const id of assigned.keys()) {
          if (!rowIds.includes(id)) bad(ev, `la respuesta menciona la fila ${id}, que no existe`);
        }
        break;
      }
      case 'table_review': {
        if (!ev.table) {
          bad(ev, 'una tarea table_review necesita "table"');
          break;
        }
        const ids = ev.table.rows.map((r) => r.id);
        if (hasDuplicates(ids)) bad(ev, 'ids de fila repetidos');
        for (const row of ev.table.rows) {
          if (row.cells.length !== ev.table.columns.length) {
            bad(ev, `la fila ${row.id} tiene ${row.cells.length} celdas y hay ${ev.table.columns.length} columnas`);
          }
        }
        checkMarked(ev, splitIds(ev.answer, ','), ids, ROWS_WORDS, bad);
        break;
      }
      case 'hotspots': {
        if (!ev.spots) {
          bad(ev, 'una tarea hotspots necesita "spots"');
          break;
        }
        const ids = ev.spots.map((s) => s.id);
        if (hasDuplicates(ids)) bad(ev, 'ids de objeto repetidos');
        checkMarked(ev, splitIds(ev.answer, ','), ids, SPOTS_WORDS, bad);
        break;
      }
      case 'sequence': {
        if (!ev.steps) {
          bad(ev, 'una tarea sequence necesita "steps" (en el orden correcto)');
          break;
        }
        const ids = ev.steps.map((s) => s.id);
        if (hasDuplicates(ids)) bad(ev, 'ids de paso repetidos');
        if (splitIds(ev.answer, '>').join('>') !== ids.join('>')) {
          bad(ev, 'la respuesta debe ser los ids de "steps" en orden, separados por ">"');
        }
        break;
      }
    }
  }

  if (task.template === 'classify' && new Set(task.evidences.map((e) => e.answer)).size < 2) {
    // Debe haber al menos dos respuestas distintas para poder mezclar.
    errors.push(`${where}: todas las evidencias tienen la misma respuesta`);
  }
}

/** En table_review y hotspots debe haber al menos un elemento marcado y al menos uno correcto. */
interface Words {
  /** "las filas", "los objetos": para frases como "no existe en …". */
  these: string;
  /** "una fila", "un objeto". */
  one: string;
  /** "todas las filas", "todos los objetos". */
  every: string;
}
const ROWS_WORDS: Words = { these: 'las filas', one: 'una fila', every: 'todas las filas' };
const SPOTS_WORDS: Words = { these: 'los objetos', one: 'un objeto', every: 'todos los objetos' };

function checkMarked(
  ev: Evidence,
  marked: string[],
  all: readonly string[],
  words: Words,
  bad: (ev: Evidence, msg: string) => void,
): void {
  if (hasDuplicates(marked)) bad(ev, `la respuesta repite ${words.one}`);
  for (const id of marked) {
    if (!all.includes(id)) bad(ev, `la respuesta menciona "${id}", que no existe en ${words.these}`);
  }
  if (marked.length === 0) bad(ev, `debe haber al menos ${words.one} marcada como problema`);
  if (marked.length >= all.length) bad(ev, `no pueden ser problema ${words.every}`);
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
    // Orden de la lista del departamento: 1..n sin huecos ni repetidos.
    const orders = playable.map((t) => t.order).sort((a, b) => (a ?? 0) - (b ?? 0));
    if (orders.some((o, i) => o !== i + 1)) {
      errors.push(
        `El departamento "${d.id}" necesita "order" 1..${playable.length} sin huecos ni repetidos (tiene: ${orders.join(', ') || 'ninguno'})`,
      );
    }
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

/**
 * Orden estable de las tareas, independiente del nombre de los archivos: primero las que
 * clasifican un control (por número de control), luego las de las otras plantillas y al final
 * las de "¿Qué control es?".
 */
export function compareTasks(a: TaskDef, b: TaskDef): number {
  if (a.order !== undefined && b.order !== undefined && a.order !== b.order) return a.order - b.order;
  const rank = (t: TaskDef) => (t.template === 'classify' ? 0 : t.template === 'recognize' ? 2 : 1);
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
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
