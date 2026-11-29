// Todas las reglas numéricas del juego viven aquí (ver 02_GAME_DESIGN.md y 06_IMPLEMENTATION_NOTES.md).

/** Nombre del juego: cambiarlo aquí lo cambia en todas las pantallas. */
export const GAME_NAME = 'Auditas of Court';

export const DEPARTMENT_IDS = ['tecnologia', 'seguridad', 'operaciones', 'gerencia'] as const;
export const ANSWERS = ['conformidad', 'no_conformidad', 'no_aplica'] as const;
/** Todas las tareas son un caso: el jugador investiga, decide y redacta su hallazgo. */
export const TEMPLATES = ['case'] as const;
export const FACILITATOR_ACTIONS = [
  'tutorial',
  'start',
  'pause',
  'resume',
  'end',
  'reset',
] as const;

// Auditoría individual
export const MATCH_SECONDS = 45 * 60;
/** Auditorías simultáneas que admite el servidor. */
export const MAX_PLAYERS = 60;

// Niveles: n = casos por tarea, seconds = tiempo límite de la tarea (decidir y redactar cada caso)
export const LEVELS = {
  1: { n: 2, seconds: 200 },
  2: { n: 2, seconds: 200 },
  3: { n: 3, seconds: 300 },
} as const;
/** Tareas completadas (antes de la actual) a partir de las cuales se sube de nivel. */
export const LEVEL_THRESHOLDS = { advanced: 4, critical: 8 } as const;

export const PRACTICE = { n: 2, seconds: 150, level: 1 } as const;

/** Registros que el jugador puede solicitar por caso antes de decidir. */
export const RECORD_QUERY_LIMIT = 2;
/** Largo máximo del hallazgo que redacta el jugador. */
/** Hallazgos incorrectos que acompañan al correcto en cada caso (4 opciones en total). */
export const DISTRACTOR_COUNT = 3;

// Incidentes: un evento con tiempo límite que el jugador atiende solo
export const INCIDENT_STARTS_SEC = [900, 1900];
export const INCIDENT_WINDOW_SEC = 120;
export const INCIDENT_PLAYERS_NEEDED = 1;
export const INCIDENT_POINTS = 150;
export const INCIDENT_BONUS_RATIO = 0.03;
export const INCIDENT_TASK = { n: 1, seconds: 150, level: 2 } as const;
export const INCIDENT_DEPARTMENT = 'operaciones' as const;

// Puntuación
export const BASE_POINTS = 100;
export const SPEED_BONUS_FACTOR = 0.5;
export const MIN_SEC_PER_EVIDENCE = 0.8;
/** Puntos máximos por razonamiento en una tarea = esto × nivel (según los criterios que el jugador cumplió). */
export const REASONING_POINTS = 50;
export const NETWORK_GRACE_MS = 2000;
/** Pasado este tiempo desde el límite, el servidor cierra solo una tarea abandonada. */
export const INSTANCE_AUTOCLOSE_MS = 15_000;

// Medalla de la auditoría
export const MEDAL_THRESHOLDS = { gold: 0.85, silver: 0.7 } as const;
/** Parte máxima de tareas con no conformidad mayor que admite cada medalla (además de la precisión). */
export const MEDAL_MAX_MAJOR_SHARE = { gold: 0.05, silver: 0.15 } as const;

// No conformidades: se registran por tarea (no en las prácticas ni en los incidentes).
export const NC_RULES = {
  /** Hasta esta parte de casos errados la no conformidad es menor; por encima, mayor. */
  minorMaxWrongShare: 1 / 2,
  /** Puntos que resta cada una a la tarea (la tarea nunca baja de 0 puntos). */
  penalty: { minor: 25, major: 60 },
} as const;
/** Dictamen de la auditoría según la parte de tareas con no conformidad. */
export const AUDIT_OPINION_RULES = {
  conformeMaxMajor: 0.05,
  conformeMaxMinor: 0.25,
  noConformeMajor: 0.15,
} as const;

// Contenido
export const MIN_BANK_SIZE = 4;

// Interfaz y red
export const NAME_MAX_LENGTH = 40;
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
