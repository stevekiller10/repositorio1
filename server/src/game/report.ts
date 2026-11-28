import { DEPARTMENT_IDS } from '@auditas/shared';
import type {
  ControlDef,
  ControlStat,
  CoverageInfo,
  DepartmentId,
  EndReason,
  IncidentSummary,
  Report,
} from '@auditas/shared';
import type { IncidentRecord } from './incidents';
import type { Player } from '../room/types';
import { aggregatePlayer, buildRanking, computeAwards, medalFor, teamAccuracy } from './awards';

export interface ReportInput {
  sessionId: string;
  endReason: EndReason;
  players: readonly Player[];
  controls: readonly ControlDef[];
  coverage: CoverageInfo;
  incidents: readonly IncidentRecord[];
  playersAtStart: number;
  startedAt: number | null;
  endedAt: number;
}

export function computeControlStats(
  players: readonly Player[],
  controls: readonly ControlDef[],
): ControlStat[] {
  const titles = new Map(controls.map((c) => [c.id, c]));
  const stats = new Map<string, ControlStat>();
  for (const p of players) {
    for (const rec of p.answers) {
      for (const item of rec.items) {
        const def = titles.get(item.controlId);
        let s = stats.get(item.controlId);
        if (!s) {
          s = {
            controlId: item.controlId,
            title: def?.title ?? item.controlId,
            department: def?.department ?? rec.department,
            attempts: 0,
            correct: 0,
            accuracy: null,
          };
          stats.set(item.controlId, s);
        }
        s.attempts++;
        if (item.correct) s.correct++;
      }
    }
  }
  const list = [...stats.values()].map((s) => ({
    ...s,
    accuracy: s.attempts > 0 ? s.correct / s.attempts : null,
  }));
  // De menor a mayor porcentaje de acierto.
  return list.sort(
    (a, b) =>
      (a.accuracy ?? 1) - (b.accuracy ?? 1) ||
      b.attempts - a.attempts ||
      a.controlId.localeCompare(b.controlId),
  );
}

export function computeDeptAccuracy(
  players: readonly Player[],
): Record<DepartmentId, number | null> {
  const sums = Object.fromEntries(DEPARTMENT_IDS.map((d) => [d, { c: 0, t: 0 }])) as Record<
    DepartmentId,
    { c: number; t: number }
  >;
  for (const p of players) {
    for (const rec of p.answers) {
      for (const item of rec.items) {
        sums[rec.department].t++;
        if (item.correct) sums[rec.department].c++;
      }
    }
  }
  return Object.fromEntries(
    DEPARTMENT_IDS.map((d) => [d, sums[d].t > 0 ? sums[d].c / sums[d].t : null]),
  ) as Record<DepartmentId, number | null>;
}

export function buildReport(input: ReportInput): Report {
  const aggs = input.players.map(aggregatePlayer);
  const awards = computeAwards(aggs);
  const ranking = buildRanking(aggs, awards);
  const accuracy = teamAccuracy(aggs);
  const controlStats = computeControlStats(input.players, input.controls);
  const incidents: IncidentSummary[] = input.incidents.map((i) => ({
    id: i.id,
    startsAtSec: i.startsAtSec,
    started: i.started,
    success: i.started ? i.success === true : null,
    participants: i.participants.length,
  }));

  return {
    sessionId: input.sessionId,
    status: input.coverage.total >= 1 ? 'complete' : 'partial',
    endReason: input.endReason,
    medal: medalFor(accuracy),
    teamAccuracy: accuracy,
    coverage: input.coverage,
    ranking,
    podium: ranking.slice(0, 3),
    awards,
    deptAccuracy: computeDeptAccuracy(input.players),
    controlStats,
    worstControls: controlStats.filter((c) => c.attempts > 0).slice(0, 3),
    playersAtStart: input.playersAtStart,
    playersAtEnd: input.players.filter((p) => p.connected).length,
    disconnections: input.players.reduce((n, p) => n + p.disconnections, 0),
    incidents,
    startedAt: input.startedAt,
    endedAt: input.endedAt,
    totalTasks: input.players.reduce(
      (n, p) => n + p.answers.filter((a) => a.kind === 'task').length,
      0,
    ),
  };
}
