// Todas las reglas numéricas del juego viven aquí (ver 02_GAME_DESIGN.md).

/** Nombre del juego: cambiarlo aquí lo cambia en todas las pantallas. */
export const GAME_NAME = 'Auditas of Court';

export const DEPARTMENT_IDS = ['tecnologia', 'seguridad', 'operaciones', 'gerencia'] as const;
export const ANSWERS = ['conformidad', 'no_conformidad', 'no_aplica'] as const;
export const TEMPLATES = [
  'classify',
  'recognize',
  'matrix',
  'table_review',
  'hotspots',
  'sequence',
] as const;
/** Objetos que se pueden dibujar en la plantilla `hotspots` (inspección de oficina). */
export const SPOT_KINDS = [
  'screen',
  'note',
  'paper',
  'usb',
  'door',
  'cabinet',
  'badge',
  'camera',
  'laptop',
  'server',
] as const;
export const FACILITATOR_ACTIONS = [
  'tutorial',
  'start',
  'pause',
  'resume',
  'end',
  'reset',
  'restart',
] as const;

// Partida
export const MATCH_SECONDS = 20 * 60;
export const MAX_PLAYERS = 30;
export const TASKS_PER_PLAYER_TARGET = 10;

// La meta de cobertura se reparte por igual entre los departamentos (ver server/src/game/coverage.ts).

// Niveles: n = evidencias por tarea, seconds = tiempo límite de la tarea
export const LEVELS = {
  1: { n: 3, seconds: 54 },
  2: { n: 4, seconds: 60 },
  3: { n: 5, seconds: 60 },
} as const;
/** Tareas completadas (antes de la actual) a partir de las cuales se sube de nivel. */
export const LEVEL_THRESHOLDS = { advanced: 4, critical: 8 } as const;

/**
 * Las plantillas con evidencias más pesadas (varias filas, pasos o objetos por evidencia)
 * muestran menos evidencias por tarea y dan más tiempo en total.
 */
export const TEMPLATE_PROFILES = {
  classify: { countFactor: 1, timeFactor: 1 },
  recognize: { countFactor: 1, timeFactor: 1 },
  matrix: { countFactor: 0.5, timeFactor: 1.5 },
  table_review: { countFactor: 0.5, timeFactor: 1.5 },
  hotspots: { countFactor: 0.5, timeFactor: 1.4 },
  sequence: { countFactor: 0.6, timeFactor: 1.3 },
} as const;

export const PRACTICE = { n: 2, seconds: 30, level: 1 } as const;

// Incidentes cooperativos
export const INCIDENT_STARTS_SEC = [360, 780];
export const INCIDENT_WINDOW_SEC = 90;
export const INCIDENT_PLAYERS_NEEDED = 3;
export const INCIDENT_POINTS = 150;
export const INCIDENT_BONUS_RATIO = 0.03;
export const INCIDENT_TASK = { n: 3, seconds: 45, level: 2 } as const;
export const INCIDENT_DEPARTMENT = 'operaciones' as const;

// Puntuación
export const BASE_POINTS = 100;
export const SPEED_BONUS_FACTOR = 0.5;
export const MIN_SEC_PER_EVIDENCE = 0.8;
export const NETWORK_GRACE_MS = 2000;
/** Pasado este tiempo desde el límite, el servidor cierra solo una tarea abandonada. */
export const INSTANCE_AUTOCLOSE_MS = 15_000;

// Medalla del equipo y reconocimientos
export const MEDAL_THRESHOLDS = { gold: 0.85, silver: 0.7 } as const;
/** Parte máxima de tareas con no conformidad mayor que admite cada medalla (además de la precisión). */
export const MEDAL_MAX_MAJOR_SHARE = { gold: 0.05, silver: 0.15 } as const;

// No conformidades: se registran por tarea (no en las prácticas ni en los incidentes).
export const NC_RULES = {
  /** Hasta esta parte de evidencias erradas la no conformidad es menor; por encima, mayor. */
  minorMaxWrongShare: 1 / 3,
  /** Puntos que resta cada una a la tarea (la tarea nunca baja de 0 puntos). */
  penalty: { minor: 25, major: 60 },
} as const;
/** Dictamen del equipo según la parte de tareas con no conformidad. */
export const AUDIT_OPINION_RULES = {
  conformeMaxMajor: 0.05,
  conformeMaxMinor: 0.25,
  noConformeMajor: 0.15,
} as const;
export const AWARD_RULES = {
  lightningMinAccuracy: 0.8,
  lightningMinTasks: 5,
  sniperMinTasks: 8,
} as const;

// Contenido
export const MIN_BANK_SIZE = 8;

// Interfaz y red
export const NAME_MAX_LENGTH = 40;
/** Largo máximo de una respuesta enviada (las plantillas con varias partes codifican más texto). */
export const ANSWER_MAX_LENGTH = 200;
export const AVATAR_PALETTE_COUNT = 6;
export const RATE_LIMIT_PER_SEC = 10;
export const STATE_BROADCAST_MS = 1000;
export const BACKUP_INTERVAL_MS = 10_000;
export const LEVEL_UP_TOAST_MS = 2000;
export const TIMER_WARNING_SEC = 10;
export const DEFAULT_PORT = 3000;

// Escenario del cliente (los mockups están dibujados a este tamaño)
export const STAGE_WIDTH = 1280;
export const STAGE_HEIGHT = 720;
