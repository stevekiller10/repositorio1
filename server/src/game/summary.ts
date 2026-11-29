import { DEPARTMENT_IDS, MEDAL_MAX_MAJOR_SHARE, MEDAL_THRESHOLDS } from '@auditas/shared';
import type { DepartmentId, Medal, PlayerSummary } from '@auditas/shared';
import type { Player } from '../room/types';

export interface PlayerAggregate {
  id: string;
  name: string;
  palette: number;
  points: number;
  /** Decisiones correctas y casos resueltos. */
  correct: number;
  total: number;
  /** Tareas normales (no incidentes). */
  tasks: number;
  incidentTasks: number;
  totalTimeMs: number;
  taskTimeMs: number;
  tasksByDept: Record<DepartmentId, number>;
  /** Tareas con no conformidad mayor y menor. */
  ncMajor: number;
  ncMinor: number;
  /** Autoevaluación: criterios cumplidos y criterios evaluados (solo de los casos acertados). */
  criteriaMet: number;
  criteriaTotal: number;
}

export function aggregatePlayer(p: Player): PlayerAggregate {
  const tasksByDept = Object.fromEntries(DEPARTMENT_IDS.map((d) => [d, 0])) as Record<
    DepartmentId,
    number
  >;
  const agg: PlayerAggregate = {
    id: p.id,
    name: p.name,
    palette: p.palette,
    points: p.points,
    correct: 0,
    total: 0,
    tasks: 0,
    incidentTasks: 0,
    totalTimeMs: 0,
    taskTimeMs: 0,
    tasksByDept,
    ncMajor: 0,
    ncMinor: 0,
    criteriaMet: 0,
    criteriaTotal: 0,
  };
  for (const rec of p.answers) {
    agg.totalTimeMs += rec.timeUsedMs;
    if (rec.kind === 'incident') agg.incidentTasks++;
    else {
      agg.tasks++;
      if (rec.nc === 'major') agg.ncMajor++;
      else if (rec.nc === 'minor') agg.ncMinor++;
      agg.taskTimeMs += rec.timeUsedMs;
      tasksByDept[rec.department]++;
    }
    for (const item of rec.items) {
      agg.total++;
      if (item.correct) agg.correct++;
      if (item.correct && item.criteriaMet !== undefined) {
        agg.criteriaMet += item.criteriaMet;
        agg.criteriaTotal += item.criteriaTotal;
      }
    }
  }
  return agg;
}

export const accuracyOf = (a: PlayerAggregate): number | null =>
  a.total > 0 ? a.correct / a.total : null;
export const reasoningOf = (a: PlayerAggregate): number | null =>
  a.criteriaTotal > 0 ? a.criteriaMet / a.criteriaTotal : null;

/** La medalla pide precisión y también pocas tareas con no conformidad mayor. */
export function medalFor(accuracy: number | null, majorShare = 0): Medal {
  if (
    accuracy !== null &&
    accuracy >= MEDAL_THRESHOLDS.gold &&
    majorShare <= MEDAL_MAX_MAJOR_SHARE.gold
  ) {
    return 'oro';
  }
  if (
    accuracy !== null &&
    accuracy >= MEDAL_THRESHOLDS.silver &&
    majorShare <= MEDAL_MAX_MAJOR_SHARE.silver
  ) {
    return 'plata';
  }
  return 'bronce';
}

export function buildSummary(a: PlayerAggregate): PlayerSummary {
  return {
    playerId: a.id,
    name: a.name,
    palette: a.palette,
    points: a.points,
    accuracy: accuracyOf(a),
    reasoning: reasoningOf(a),
    tasks: a.tasks,
    incidentTasks: a.incidentTasks,
    avgTaskMs: a.tasks > 0 ? a.taskTimeMs / a.tasks : null,
    totalTimeMs: a.totalTimeMs,
    tasksByDept: a.tasksByDept,
    ncMajor: a.ncMajor,
    ncMinor: a.ncMinor,
  };
}
