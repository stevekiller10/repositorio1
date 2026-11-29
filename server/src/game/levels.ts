import { LEVELS, LEVEL_THRESHOLDS, TEMPLATE_PROFILES } from '@auditas/shared';
import type { GameSettings, Level, Template } from '@auditas/shared';

/** Nivel del jugador según las tareas que ya completó (sin contar la actual). */
export function levelFor(
  tasksCompleted: number,
  thresholds: GameSettings['levelThresholds'] = LEVEL_THRESHOLDS,
): Level {
  if (tasksCompleted >= thresholds.critical) return 3;
  if (tasksCompleted >= thresholds.advanced) return 2;
  return 1;
}

/**
 * Evidencias y tiempo de una tarea. Las plantillas con evidencias pesadas (matrix, table_review,
 * hotspots, sequence) muestran menos evidencias y dan más tiempo en total.
 */
export function levelParams(
  level: Level,
  template: Template = 'classify',
  levels: GameSettings['levels'] = LEVELS,
): { n: number; seconds: number } {
  const base = levels[level];
  const profile = TEMPLATE_PROFILES[template];
  return {
    n: Math.max(1, Math.round(base.n * profile.countFactor)),
    seconds: Math.round(base.seconds * profile.timeFactor),
  };
}
