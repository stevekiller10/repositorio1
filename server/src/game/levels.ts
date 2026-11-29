import { LEVELS, LEVEL_THRESHOLDS } from '@auditas/shared';
import type { GameSettings, Level } from '@auditas/shared';

/** Nivel del jugador según las tareas que ya completó (sin contar la actual). */
export function levelFor(
  tasksCompleted: number,
  thresholds: GameSettings['levelThresholds'] = LEVEL_THRESHOLDS,
): Level {
  if (tasksCompleted >= thresholds.critical) return 3;
  if (tasksCompleted >= thresholds.advanced) return 2;
  return 1;
}

/** Casos y tiempo de una tarea según el nivel. */
export function levelParams(
  level: Level,
  levels: GameSettings['levels'] = LEVELS,
): { n: number; seconds: number } {
  const base = levels[level];
  return { n: Math.max(1, base.n), seconds: base.seconds };
}
