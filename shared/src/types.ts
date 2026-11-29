import type { ANSWERS, DEPARTMENT_IDS, FACILITATOR_ACTIONS, TEMPLATES } from './constants';
import type {
  ControlDef,
  DepartmentDef,
  InspectPayload,
  NpcDef,
  TaskSubmitPayload,
} from './schemas';

export type DepartmentId = (typeof DEPARTMENT_IDS)[number];
export type Answer = (typeof ANSWERS)[number];
export type Template = (typeof TEMPLATES)[number];
export type FacilitatorAction = (typeof FACILITATOR_ACTIONS)[number];
export type Level = 1 | 2 | 3;
export type TaskKind = 'task' | 'incident' | 'practice';

/**
 * Estado global de la sesión. PRACTICE y READY se conservan por compatibilidad con
 * el documento de diseño, pero en la implementación son etapas de cada jugador
 * (ver PlayerStage): la sesión permanece en TUTORIAL mientras cada uno avanza.
 */
export type SessionState =
  'LOBBY' | 'TUTORIAL' | 'PRACTICE' | 'READY' | 'PLAYING' | 'PAUSED' | 'ENDED';

/** No conformidad de una tarea: ninguna, menor o mayor. */
export type NcLevel = 'none' | 'minor' | 'major';
export type AuditOpinion = 'conforme' | 'observaciones' | 'no_conforme';

export type PlayerStage = 'lobby' | 'tutorial' | 'practice' | 'ready' | 'playing';
export type EndReason = 'complete' | 'time' | 'facilitator';
export type Medal = 'oro' | 'plata' | 'bronce';

export type ErrorCode =
  | 'INVALID_PAYLOAD'
  | 'RATE_LIMIT'
  | 'NAME_REQUIRED'
  | 'ROOM_FULL'
  | 'UNKNOWN_TOKEN'
  | 'NOT_JOINED'
  | 'NOT_AUTHORIZED'
  | 'BAD_PIN'
  | 'INVALID_ACTION'
  | 'GAME_NOT_PLAYING'
  | 'GAME_PAUSED'
  | 'GAME_ENDED'
  | 'NOT_IN_TUTORIAL'
  | 'TASK_NOT_FOUND'
  | 'INCIDENT_NOT_ACTIVE'
  | 'INCIDENT_ALREADY_JOINED'
  | 'INSTANCE_NOT_FOUND'
  | 'INSTANCE_NOT_YOURS'
  | 'ALREADY_SUBMITTED'
  | 'TASK_DONE';

export type AckResponse<T> =
  { ok: true; data: T } | { ok: false; error: { code: ErrorCode; message: string } };
export type Ack<T> = (res: AckResponse<T>) => void;

// ---------- Catálogo público de contenido (sin respuestas) ----------

export interface CatalogTask {
  id: string;
  department: DepartmentId;
  template: Template;
  controlIds: string[];
  title: string;
  npcLine?: string;
  isIncident: boolean;
  isPractice: boolean;
}

export interface Catalog {
  departments: DepartmentDef[];
  controls: ControlDef[];
  npcs: NpcDef[];
  tasks: CatalogTask[];
}

// ---------- Estado público ----------

export interface PublicPlayer {
  id: string;
  name: string;
  department: DepartmentId | null;
  connected: boolean;
  palette: number;
  stage: PlayerStage;
}

export interface CoverageInfo {
  byDept: Record<DepartmentId, number>;
  total: number;
}

export interface IncidentPublic {
  id: number;
  remainingMs: number;
  participants: number;
  needed: number;
  participantIds: string[];
}

export interface PublicState {
  roomId: string;
  sessionId: string;
  state: SessionState;
  matchMs: number;
  remainingMs: number;
  targetTotal: number;
  targets: Record<DepartmentId, number>;
  completed: Record<DepartmentId, number>;
  bonusTasks: number;
  coverage: CoverageInfo;
  players: PublicPlayer[];
  taskCounts: Record<string, number>;
  incident: IncidentPublic | null;
  incidentsResolved: number;
  endReason: EndReason | null;
  report: Report | null;
}

export interface SelfState {
  id: string;
  name: string;
  palette: number;
  stage: PlayerStage;
  department: DepartmentId | null;
  points: number;
  tasksCompleted: number;
  level: Level;
  accuracy: number | null;
  incidentsJoined: number;
  joinedIncidentIds: number[];
  ncMajor: number;
  ncMinor: number;
}

export interface TaskCard {
  taskId: string;
  template: Template;
  controlIds: string[];
  title: string;
  isIncident: boolean;
  /** Para este jugador: ya hecha (no se puede repetir) o disponible. */
  status: 'done' | 'available';
  /** No conformidad registrada si ya la hizo. */
  nc: NcLevel | null;
}

// ---------- Tareas ----------

/** Registro que el jugador puede solicitar: solo se conoce el nombre hasta pedirlo. */
export interface PublicRecord {
  id: string;
  name: string;
}

/** Opción de hallazgo tal como la ve el jugador (el orden cambia en cada presentación). */
export interface PublicOption {
  id: string;
  text: string;
}

/** Caso tal como lo ve el jugador: sin respuesta ni motivo; no se sabe cuál opción es la correcta. */
export interface PublicEvidence {
  id: string;
  text: string;
  records: PublicRecord[];
  options: PublicOption[];
}

export interface TaskInstancePublic {
  instanceId: string;
  taskId: string;
  kind: TaskKind;
  template: Template;
  department: DepartmentId;
  controlIds: string[];
  title: string;
  npcLine?: string;
  level: Level;
  durationMs: number;
  remainingMs: number;
  /** Registros que se pueden solicitar por caso. */
  queryLimit: number;
  evidences: PublicEvidence[];
}

/** Contenido de un registro solicitado, con las consultas que quedan para ese caso. */
export interface RecordOpened {
  id: string;
  name: string;
  detail: string;
  queriesLeft: number;
}

export interface ResultRecord {
  id: string;
  name: string;
  detail: string;
  key: boolean;
  /** El jugador lo solicitó. */
  consulted: boolean;
}

export interface ResultItem {
  evidenceId: string;
  text: string;
  given: Answer | null;
  answer: Answer;
  /** Decisión correcta. */
  correct: boolean;
  why: string;
  /** Hallazgo que eligió el jugador (texto) y el correcto. */
  choice: string | null;
  finding: string;
  /** Eligió el hallazgo correcto (solo cuenta si la decisión también fue correcta). */
  findingOk: boolean;
  records: ResultRecord[];
}

export interface TaskResult {
  instanceId: string;
  taskId: string;
  kind: TaskKind;
  template: Template;
  department: DepartmentId;
  controlIds: string[];
  level: Level;
  items: ResultItem[];
  correctCount: number;
  total: number;
  accuracy: number;
  timeUsedMs: number;
  timedOut: boolean;
  points: number;
  speedBonus: boolean;
  levelBefore: Level;
  levelAfter: Level;
  totalPoints: number;
  tasksCompleted: number;
  /** No conformidad de esta tarea (solo en tareas normales). */
  nc?: NcLevel;
  /** Puntos descontados por la no conformidad. */
  ncPenalty?: number;
  /** Puntos de razonamiento ganados por elegir bien el hallazgo y el máximo posible (0 en la práctica). */
  reasoningPoints: number;
  reasoningMax: number;
  incident?: { joined: boolean; participants: number; needed: number };
}

// ---------- Informe final ----------

export interface PlayerSummary {
  playerId: string;
  name: string;
  palette: number;
  points: number;
  /** Decisiones correctas / casos. */
  accuracy: number | null;
  /** Hallazgos bien elegidos / casos con decisión correcta. */
  reasoning: number | null;
  tasks: number;
  incidentTasks: number;
  avgTaskMs: number | null;
  totalTimeMs: number;
  tasksByDept: Record<DepartmentId, number>;
  ncMajor: number;
  ncMinor: number;
}

export interface ControlStat {
  controlId: string;
  title: string;
  department: DepartmentId;
  attempts: number;
  correct: number;
  accuracy: number | null;
}

export interface NcStat {
  controlId: string;
  title: string;
  department: DepartmentId;
  major: number;
  minor: number;
  /** Tareas de este control que se completaron. */
  tasks: number;
}

export interface IncidentSummary {
  id: number;
  startsAtSec: number;
  started: boolean;
  success: boolean | null;
  participants: number;
}

export interface Report {
  sessionId: string;
  status: 'complete' | 'partial';
  endReason: EndReason;
  medal: Medal;
  accuracy: number | null;
  reasoning: number | null;
  coverage: CoverageInfo;
  summary: PlayerSummary;
  deptAccuracy: Record<DepartmentId, number | null>;
  controlStats: ControlStat[];
  worstControls: ControlStat[];
  /** No conformidades y dictamen de la auditoría. */
  ncMajor: number;
  ncMinor: number;
  ncByControl: NcStat[];
  opinion: AuditOpinion;
  disconnections: number;
  incidents: IncidentSummary[];
  startedAt: number | null;
  endedAt: number;
  totalTasks: number;
}

// ---------- Docente ----------

export interface FacilitatorPlayer {
  id: string;
  name: string;
  connected: boolean;
  /** Estado de su auditoría. */
  audit: SessionState;
  stage: PlayerStage;
  department: DepartmentId | null;
  tasks: number;
  points: number;
  accuracy: number | null;
  ncMajor: number;
  ncMinor: number;
  remainingMs: number;
  /** Avance de cobertura de su auditoría (0 a 1). */
  coverage: number;
}

/** Reglas de la auditoría ajustables por el docente (valores por defecto en constants.ts). */
export interface GameSettings {
  matchSeconds: number;
  /** Auditorías simultáneas que admite el servidor. */
  maxPlayers: number;
  levels: Record<Level, { n: number; seconds: number }>;
  levelThresholds: { advanced: number; critical: number };
  incidents: { startsSec: number[]; windowSec: number; points: number };
}

/** Fase de la partida común: sala de espera, en juego, en pausa o terminada. */
export type MatchPhase = 'LOBBY' | 'PLAYING' | 'PAUSED' | 'ENDED';

/** Persona en la sala de espera y el marcador. */
export interface LobbyPlayer {
  id: string;
  name: string;
  palette: number;
  connected: boolean;
  /** Terminó el tutorial y la práctica. */
  ready: boolean;
  tasks: number;
  points: number;
  /** Ya entregó su informe. */
  finished: boolean;
}

export interface MatchInfo {
  phase: MatchPhase;
  matchMs: number;
  remainingMs: number;
  players: LobbyPlayer[];
}

export interface FacilitatorState {
  phase: MatchPhase;
  matchMs: number;
  remainingMs: number;
  players: FacilitatorPlayer[];
  settings: GameSettings;
  stats: {
    total: number;
    connected: number;
    playing: number;
    finished: number;
    tasksCompleted: number;
  };
}

export interface ServerInfo {
  joinUrls: string[];
  gameName: string;
}

// ---------- Eventos de Socket.IO ----------

export interface Welcome {
  token: string;
  playerId: string;
  self: SelfState;
  catalog: Catalog;
  instance: TaskInstancePublic | null;
}

export interface ServerToClientEvents {
  'state:update': (state: PublicState) => void;
  'player:self': (self: SelfState) => void;
  'coverage:update': (payload: CoverageInfo & { at: number }) => void;
  'task:closed': (payload: { instanceId: string }) => void;
  'incident:start': (payload: IncidentPublic) => void;
  'incident:progress': (payload: IncidentPublic) => void;
  'incident:end': (payload: { id: number; success: boolean }) => void;
  'game:end': (report: Report) => void;
  'facilitator:state': (state: FacilitatorState) => void;
  /** El docente borró los resultados: la auditoría de esta persona ya no existe. */
  'audit:cleared': () => void;
  /** Sala de espera y marcador de la partida común. */
  'match:update': (match: MatchInfo) => void;
}

export interface ClientToServerEvents {
  'player:join': (payload: { name: string }, ack: Ack<Welcome>) => void;
  'player:rejoin': (payload: { token: string }, ack: Ack<Welcome>) => void;
  'viewer:join': (payload: Record<string, never>, ack: Ack<{ catalog: Catalog }>) => void;
  'facilitator:auth': (payload: { pin: string }, ack: Ack<{ catalog: Catalog }>) => void;
  'facilitator:action': (payload: { action: FacilitatorAction }, ack: Ack<null>) => void;
  'facilitator:settings': (payload: GameSettings, ack: Ack<null>) => void;
  'audit:end': (payload: Record<string, never>, ack: Ack<null>) => void;
  'practice:request': (payload: Record<string, never>, ack: Ack<TaskInstancePublic>) => void;
  'practice:submit': (payload: TaskSubmitPayload, ack: Ack<TaskResult>) => void;
  'dept:enter': (payload: { department: DepartmentId }, ack: Ack<TaskCard[]>) => void;
  'task:request': (payload: { taskId: string }, ack: Ack<TaskInstancePublic>) => void;
  'evidence:inspect': (payload: InspectPayload, ack: Ack<RecordOpened>) => void;
  'task:submit': (payload: TaskSubmitPayload, ack: Ack<TaskResult>) => void;
}

export type ServerEventName = keyof ServerToClientEvents;
export type ServerEventPayload<E extends ServerEventName> = Parameters<ServerToClientEvents[E]>;
