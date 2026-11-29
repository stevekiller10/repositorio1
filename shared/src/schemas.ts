import { z } from 'zod';
import {
  ANSWERS,
  DEPARTMENT_IDS,
  FACILITATOR_ACTIONS,
  ANSWER_MAX_LENGTH,
  NAME_MAX_LENGTH,
  SPOT_KINDS,
  TEMPLATES,
} from './constants';

// ---------- Contenido (archivos JSON de content/) ----------

export const departmentIdSchema = z.enum(DEPARTMENT_IDS);
export const answerSchema = z.enum(ANSWERS);
export const templateSchema = z.enum(TEMPLATES);
export const difficultySchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);

const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'color hexadecimal #RRGGBB');
const controlId = z.string().regex(/^A\.\d+\.\d+$/, 'id de control con formato A.n.n');

export const departmentSchema = z
  .object({
    id: departmentIdSchema,
    name: z.string().min(1),
    shortName: z.string().min(1),
    color: hexColor,
    npcId: z.string().min(1),
  })
  .strict();

export const controlSchema = z
  .object({
    id: controlId,
    title: z.string().min(1),
    department: departmentIdSchema,
    summary: z.string().min(1),
    method: z.string().min(1),
  })
  .strict();

export const npcSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    role: z.string().min(1),
    department: departmentIdSchema,
    welcome: z.array(z.string().min(1)).min(1).max(2),
    palette: z.number().int().min(0),
  })
  .strict();

// Identificadores de filas, pasos y objetos: sin separadores, porque se codifican en las respuestas.
const partId = z.string().regex(/^[A-Za-z0-9_-]{1,12}$/, 'id corto sin espacios ni signos');
const labeled = z.object({ id: partId, label: z.string().min(1) }).strict();

/** Tabla de la plantilla `table_review`. */
export const tableSchema = z
  .object({
    columns: z.array(z.string().min(1)).min(2).max(5),
    rows: z
      .array(z.object({ id: partId, cells: z.array(z.string().min(1)).min(2).max(5) }).strict())
      .min(3)
      .max(8),
  })
  .strict();

/** Objeto de la escena de la plantilla `hotspots`. */
export const spotSchema = z
  .object({
    id: partId,
    kind: z.enum(SPOT_KINDS),
    name: z.string().min(1),
    detail: z.string().min(1),
  })
  .strict();

export const evidenceSchema = z
  .object({
    id: z.string().min(1),
    text: z.string().min(1),
    answer: z.string().min(1),
    options: z.array(controlId).min(2).max(4).optional(),
    rows: z.array(labeled).min(2).max(4).optional(), // matrix
    table: tableSchema.optional(), // table_review
    spots: z.array(spotSchema).min(4).max(8).optional(), // hotspots
    steps: z.array(labeled).min(3).max(7).optional(), // sequence (en el orden correcto)
    controlId: controlId.optional(),
    difficulty: difficultySchema,
    why: z.string().min(1),
    validated: z.boolean(),
  })
  .strict();

export const taskDefSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/, 'id en minúsculas, números y guiones'),
    department: departmentIdSchema,
    controlIds: z.array(controlId).min(1),
    template: templateSchema,
    title: z.string().min(1),
    /** Posición de la tarea en la lista de su departamento (1, 2, 3…). Es solo el orden en que se muestran. */
    order: z.number().int().min(1).max(9).optional(),
    npcLine: z.string().min(1).optional(),
    categories: z.array(answerSchema).min(2).optional(),
    evidences: z.array(evidenceSchema).min(1),
    isIncident: z.boolean().optional(),
    isPractice: z.boolean().optional(),
  })
  .strict();

export const departmentsFileSchema = z.array(departmentSchema);
export const controlsFileSchema = z.array(controlSchema);
export const npcsFileSchema = z.array(npcSchema);

// ---------- Mensajes del protocolo (cliente -> servidor) ----------

export const joinPayloadSchema = z.object({ name: z.string().max(NAME_MAX_LENGTH * 4) });
export const rejoinPayloadSchema = z.object({ token: z.string().min(10).max(200) });
export const emptyPayloadSchema = z.object({}).passthrough();
export const facilitatorAuthSchema = z.object({ pin: z.string().max(64) });
export const facilitatorActionSchema = z.object({ action: z.enum(FACILITATOR_ACTIONS) });
export const deptEnterSchema = z.object({ department: departmentIdSchema });
export const taskRequestSchema = z.object({ taskId: z.string().min(1).max(100) });
export const taskSubmitSchema = z.object({
  instanceId: z.string().min(1).max(100),
  answers: z
    .array(
      z.object({
        evidenceId: z.string().min(1).max(100),
        given: z.string().max(ANSWER_MAX_LENGTH).nullable(),
      }),
    )
    .max(10),
});

// ---------- Tipos derivados ----------

export type DepartmentDef = z.infer<typeof departmentSchema>;
export type ControlDef = z.infer<typeof controlSchema>;
export type NpcDef = z.infer<typeof npcSchema>;
export type Evidence = z.infer<typeof evidenceSchema>;
export type TableData = z.infer<typeof tableSchema>;
export type SpotDef = z.infer<typeof spotSchema>;
export type TaskDef = z.infer<typeof taskDefSchema>;
export type TaskSubmitPayload = z.infer<typeof taskSubmitSchema>;
