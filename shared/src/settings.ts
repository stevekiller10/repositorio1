import { z } from 'zod';
import {
  INCIDENT_POINTS,
  INCIDENT_STARTS_SEC,
  INCIDENT_WINDOW_SEC,
  LEVELS,
  LEVEL_THRESHOLDS,
  MATCH_SECONDS,
  MAX_PLAYERS,
} from './constants';
import type { GameSettings } from './types';

/** Reglas de la partida que el facilitador puede ajustar antes de iniciar la auditoría. */

export const SETTINGS_LIMITS = {
  matchSeconds: { min: 60, max: 7200 },
  maxPlayers: { min: 1, max: 200 },
  levelN: { min: 1, max: 15 },
  levelSeconds: { min: 10, max: 300 },
  threshold: { min: 1, max: 50 },
  incidentMax: 4,
  incidentStartMin: 5,
  incidentEndMargin: 10,
  windowSec: { min: 10, max: 600 },
  points: { min: 0, max: 2000 },
} as const;

/** Valores por defecto; con `matchSeconds` distinto de 45 min, los incidentes se reparten en la misma proporción. */
export function defaultGameSettings(matchSeconds: number = MATCH_SECONDS): GameSettings {
  const scale = matchSeconds / MATCH_SECONDS;
  return {
    matchSeconds,
    maxPlayers: MAX_PLAYERS,
    levels: {
      1: { ...LEVELS[1] },
      2: { ...LEVELS[2] },
      3: { ...LEVELS[3] },
    },
    levelThresholds: { ...LEVEL_THRESHOLDS },
    incidents: {
      startsSec: INCIDENT_STARTS_SEC.map((s) => Math.round(s * scale)),
      windowSec: Math.max(10, Math.round(INCIDENT_WINDOW_SEC * Math.min(1, scale * 2))),
      points: INCIDENT_POINTS,
    },
  };
}

const L = SETTINGS_LIMITS;
const int = (label: string, min: number, max: number) =>
  z
    .number({ error: `${label}: escribe un número.` })
    .int(`${label}: debe ser un número entero.`)
    .min(min, `${label}: mínimo ${min}.`)
    .max(max, `${label}: máximo ${max}.`);

const levelSchema = (name: string) =>
  z.object({
    n: int(`${name}, evidencias por tarea`, L.levelN.min, L.levelN.max),
    seconds: int(`${name}, segundos por tarea`, L.levelSeconds.min, L.levelSeconds.max),
  });

export const gameSettingsSchema = z
  .object({
    matchSeconds: int('Duración de la partida (segundos)', L.matchSeconds.min, L.matchSeconds.max),
    maxPlayers: int('Máximo de jugadores', L.maxPlayers.min, L.maxPlayers.max),
    levels: z.object({
      1: levelSchema('Nivel 1'),
      2: levelSchema('Nivel 2'),
      3: levelSchema('Nivel 3'),
    }),
    levelThresholds: z.object({
      advanced: int('Tareas para el nivel 2', L.threshold.min, L.threshold.max),
      critical: int('Tareas para el nivel 3', L.threshold.min, L.threshold.max),
    }),
    incidents: z.object({
      startsSec: z
        .array(int('Inicio de incidente (segundos)', L.incidentStartMin, 7200))
        .max(L.incidentMax, `Como máximo ${L.incidentMax} incidentes.`),
      windowSec: int('Ventana del incidente (segundos)', L.windowSec.min, L.windowSec.max),
      points: int('Puntos por incidente', L.points.min, L.points.max),
    }),
  })
  .superRefine((s, ctx) => {
    if (s.levelThresholds.critical <= s.levelThresholds.advanced) {
      ctx.addIssue({
        code: 'custom',
        path: ['levelThresholds', 'critical'],
        message: 'El nivel 3 debe pedir más tareas que el nivel 2.',
      });
    }
    const starts = s.incidents.startsSec;
    for (let i = 0; i < starts.length; i++) {
      const at = starts[i]!;
      if (i > 0 && at <= starts[i - 1]!) {
        ctx.addIssue({
          code: 'custom',
          path: ['incidents', 'startsSec'],
          message: 'Los incidentes deben ir en orden creciente de tiempo.',
        });
        break;
      }
      if (at > s.matchSeconds - L.incidentEndMargin) {
        ctx.addIssue({
          code: 'custom',
          path: ['incidents', 'startsSec'],
          message: 'Los incidentes deben empezar antes de que termine la partida.',
        });
        break;
      }
    }
  });
