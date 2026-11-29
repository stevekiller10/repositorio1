import type {
  DepartmentId,
  EndReason,
  Evidence,
  Level,
  NcLevel,
  PlayerStage,
  PublicEvidence,
  SessionState,
  TaskKind,
} from '@auditas/shared';
import type { IncidentRecord } from '../game/incidents';

export interface AnswerItem {
  evidenceId: string;
  controlId: string;
  text: string;
  given: string | null;
  answer: string;
  givenLabel?: string;
  answerLabel?: string;
  correct: boolean;
}

export interface AnswerRecord {
  taskId: string;
  controlIds: string[];
  department: DepartmentId;
  template: string;
  level: Level;
  kind: Exclude<TaskKind, 'practice'>;
  startedAt: number;
  submittedAt: number;
  timeUsedMs: number;
  timedOut: boolean;
  items: AnswerItem[];
  pointsAwarded: number;
  /** No conformidad de la tarea (ausente en respaldos anteriores: se toma como ninguna). */
  nc?: NcLevel;
  ncPenalty?: number;
}

/** Tarea abierta de un jugador: guarda las evidencias con respuesta (solo en el servidor). */
export interface TaskInstance {
  id: string;
  playerId: string;
  taskId: string;
  kind: TaskKind;
  level: Level;
  startedAt: number;
  limitMs: number;
  evidences: Evidence[];
  /** Lo que ve el jugador (sin respuestas; los pasos de `sequence` ya mezclados). */
  presented: PublicEvidence[];
  incidentId: number | null;
  submitted: boolean;
}

export interface Player {
  id: string;
  token: string;
  name: string;
  palette: number;
  connected: boolean;
  stage: PlayerStage;
  department: DepartmentId | null;
  tasksCompleted: number;
  level: Level;
  points: number;
  seenEvidenceIds: Set<string>;
  answers: AnswerRecord[];
  incidentsJoined: number;
  joinedIncidentIds: number[];
  practiceDone: boolean;
  disconnections: number;
  open: TaskInstance | null;
}

export interface Session {
  id: string;
  state: SessionState;
  createdAt: number;
  startedAt: number | null;
  endsAt: number | null;
  pausedAt: number | null;
  endedAt: number | null;
  endReason: EndReason | null;
  targetTotal: number;
  targets: Record<DepartmentId, number>;
  completed: Record<DepartmentId, number>;
  bonusTasks: number;
  taskCounts: Record<string, number>;
  incidents: IncidentRecord[];
  playersAtStart: number;
  players: Map<string, Player>;
}
