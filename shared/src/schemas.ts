import { z } from 'zod';
import {
  ANSWERS,
  DEPARTMENT_IDS,
  FACILITATOR_ACTIONS,
  NAME_MAX_LENGTH,
  NOTE_MAX_LENGTH,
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

// Identificadores de registros y criterios: cortos y sin signos.
const partId = z.string().regex(/^[A-Za-z0-9_-]{1,12}$/, 'id corto sin espacios ni signos');

/** Registro de la empresa que el jugador puede solicitar antes de decidir. */
export const recordSchema = z
  .object({
    id: partId,
    name: z.string().min(1).max(60),
    detail: z.string().min(1).max(280),
    /** Aporta un hecho necesario para decidir; los demás son de contexto o distractores. */
    key: z.boolean().optional(),
  })
  .strict();

/** Criterio con el que el jugador se autoevalúa su hallazgo redactado. */
export const criterionSchema = z
  .object({
    id: partId,
    text: z.string().min(1).max(150),
  })
  .strict();

/** Un caso: situación general, registros por investigar, decisión y hallazgo redactado. */
export const evidenceSchema = z
  .object({
    id: z.string().min(1),
    /** Situación, planteada en general: los hechos precisos están en los registros. */
    text: z.string().min(1).max(300),
    answer: answerSchema,
    difficulty: difficultySchema,
    /** Por qué esa es la decisión correcta. */
    why: z.string().min(1),
    /** Criterios de una buena respuesta redactada (2 a 4). */
    criteria: z.array(criterionSchema).min(2).max(4),
    /** Hallazgo modelo (qué se encontró y qué se recomienda). */
    model: z.string().min(1).max(450),
    records: z.array(recordSchema).min(2).max(4),
    validated: z.boolean(),
  })
  .strict();

export const taskDefSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/, 'id en minúsculas, números y guiones'),
    department: departmentIdSchema,
    /** El control principal va primero. */
    controlIds: z.array(controlId).min(1),
    template: templateSchema,
    title: z.string().min(1),
    npcLine: z.string().min(1).optional(),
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
        given: answerSchema.nullable(),
        /** Hallazgo redactado por el jugador. */
        note: z.string().max(NOTE_MAX_LENGTH).default(''),
      }),
    )
    .max(10),
});
export const inspectSchema = z.object({
  instanceId: z.string().min(1).max(100),
  evidenceId: z.string().min(1).max(100),
  recordId: z.string().min(1).max(20),
});
export const assessSchema = z.object({
  instanceId: z.string().min(1).max(100),
  /** Criterios que el jugador marca como cumplidos, por caso. */
  met: z
    .array(
      z.object({
        evidenceId: z.string().min(1).max(100),
        criteria: z.array(z.string().min(1).max(20)).max(6),
      }),
    )
    .max(10),
});

// ---------- Tipos derivados ----------

export type DepartmentDef = z.infer<typeof departmentSchema>;
export type ControlDef = z.infer<typeof controlSchema>;
export type NpcDef = z.infer<typeof npcSchema>;
export type Evidence = z.infer<typeof evidenceSchema>;
export type TaskDef = z.infer<typeof taskDefSchema>;
export type TaskSubmitPayload = z.infer<typeof taskSubmitSchema>;
export type InspectPayload = z.infer<typeof inspectSchema>;
export type AssessPayload = z.infer<typeof assessSchema>;
export type RecordDef = z.infer<typeof recordSchema>;
export type CriterionDef = z.infer<typeof criterionSchema>;
