import {
  AWARD_RULES,
  DEPARTMENT_IDS,
  MEDAL_MAX_MAJOR_SHARE,
  MEDAL_THRESHOLDS,
} from '@auditas/shared';
import type { AwardId, AwardResult, DepartmentId, Medal, RankingEntry } from '@auditas/shared';
import type { Player } from '../room/types';

export interface PlayerAggregate {
  id: string;
  name: string;
  palette: number;
  points: number;
  correct: number;
  total: number;
  /** Tareas normales (no incidentes). */
  tasks: number;
  incidentTasks: number;
  totalTimeMs: number;
  taskTimeMs: number;
  tasksByDept: Record<DepartmentId, number>;
  noConformityHits: number;
  incidentsJoined: number;
  /** Tareas con no conformidad mayor y menor. */
  ncMajor: number;
  ncMinor: number;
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
    noConformityHits: 0,
    incidentsJoined: p.incidentsJoined,
    ncMajor: 0,
    ncMinor: 0,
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
      if (item.correct) {
        agg.correct++;
        if (item.answer === 'no_conformidad') agg.noConformityHits++;
      }
    }
  }
  return agg;
}

const accuracyOf = (a: PlayerAggregate): number | null =>
  a.total > 0 ? a.correct / a.total : null;
const avgTaskMs = (a: PlayerAggregate): number | null =>
  a.tasks > 0 ? a.taskTimeMs / a.tasks : null;

/** Orden: puntos, luego precisión total y luego menor tiempo total. */
export function rankPlayers(aggs: readonly PlayerAggregate[]): PlayerAggregate[] {
  return [...aggs].sort(
    (a, b) =>
      b.points - a.points ||
      (accuracyOf(b) ?? -1) - (accuracyOf(a) ?? -1) ||
      a.totalTimeMs - b.totalTimeMs ||
      a.name.localeCompare(b.name, 'es'),
  );
}

function pickBest(
  candidates: readonly PlayerAggregate[],
  value: (a: PlayerAggregate) => number,
  tiebreak: (a: PlayerAggregate) => number = () => 0,
  direction: 'max' | 'min' = 'max',
): PlayerAggregate | null {
  if (candidates.length === 0) return null;
  const sign = direction === 'max' ? -1 : 1;
  return (
    [...candidates].sort(
      (a, b) =>
        sign * (value(a) - value(b)) ||
        -(tiebreak(a) - tiebreak(b)) ||
        a.totalTimeMs - b.totalTimeMs ||
        a.name.localeCompare(b.name, 'es'),
    )[0] ?? null
  );
}

export function computeAwards(aggs: readonly PlayerAggregate[]): AwardResult[] {
  const result = (
    id: AwardId,
    winner: PlayerAggregate | null,
    value: number | null,
  ): AwardResult => ({
    id,
    playerId: winner?.id ?? null,
    name: winner?.name ?? null,
    value: winner ? value : null,
  });

  const eagle = pickBest(
    aggs.filter((a) => a.noConformityHits > 0),
    (a) => a.noConformityHits,
  );

  const lightning = pickBest(
    aggs.filter(
      (a) =>
        a.tasks >= AWARD_RULES.lightningMinTasks &&
        (accuracyOf(a) ?? 0) >= AWARD_RULES.lightningMinAccuracy,
    ),
    (a) => avgTaskMs(a) ?? Infinity,
    () => 0,
    'min',
  );

  const minDept = (a: PlayerAggregate) => Math.min(...DEPARTMENT_IDS.map((d) => a.tasksByDept[d]));
  const allTerrain = pickBest(
    aggs.filter((a) => minDept(a) > 0),
    minDept,
    (a) => a.tasks,
  );

  const sniper = pickBest(
    aggs.filter((a) => a.tasks >= AWARD_RULES.sniperMinTasks && a.total > 0),
    (a) => accuracyOf(a) ?? 0,
    (a) => a.tasks,
  );

  const spirit = pickBest(
    aggs.filter((a) => a.incidentsJoined > 0),
    (a) => a.incidentsJoined,
  );

  return [
    result('eagle_eye', eagle, eagle?.noConformityHits ?? null),
    result('lightning', lightning, lightning ? (avgTaskMs(lightning) ?? null) : null),
    result('all_terrain', allTerrain, allTerrain ? minDept(allTerrain) : null),
    result('sniper', sniper, sniper ? (accuracyOf(sniper) ?? null) : null),
    result('team_spirit', spirit, spirit?.incidentsJoined ?? null),
  ];
}

/** Precisión del equipo = evidencias correctas / evidencias totales de todos. */
export function teamAccuracy(aggs: readonly PlayerAggregate[]): number | null {
  let correct = 0;
  let total = 0;
  for (const a of aggs) {
    correct += a.correct;
    total += a.total;
  }
  return total > 0 ? correct / total : null;
}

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

export function buildRanking(
  aggs: readonly PlayerAggregate[],
  awards: readonly AwardResult[],
): RankingEntry[] {
  return rankPlayers(aggs).map((a, i) => ({
    rank: i + 1,
    playerId: a.id,
    name: a.name,
    palette: a.palette,
    points: a.points,
    accuracy: accuracyOf(a),
    tasks: a.tasks,
    incidentTasks: a.incidentTasks,
    avgTaskMs: avgTaskMs(a),
    totalTimeMs: a.totalTimeMs,
    tasksByDept: a.tasksByDept,
    awards: awards.filter((w) => w.playerId === a.id).map((w) => w.id),
    ncMajor: a.ncMajor,
    ncMinor: a.ncMinor,
  }));
}
