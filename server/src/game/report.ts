import { DEPARTMENT_IDS } from '@auditas/shared';
import type {
  ControlDef,
  ControlStat,
  CoverageInfo,
  DepartmentId,
  EndReason,
  IncidentSummary,
  NcStat,
  Report,
} from '@auditas/shared';
import type { IncidentRecord } from './incidents';
import type { Player } from '../room/types';
import { accuracyOf, aggregatePlayer, buildSummary, medalFor, reasoningOf } from './summary';
import { auditOpinion } from './nonconformity';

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

/** No conformidades por control: se atribuyen al control principal de la tarea (el primero de su lista). */
export function computeNc(
  players: readonly Player[],
  controls: readonly ControlDef[],
): { major: number; minor: number; tasks: number; byControl: NcStat[] } {
  const defs = new Map(controls.map((c) => [c.id, c]));
  const stats = new Map<string, NcStat>();
  let major = 0;
  let minor = 0;
  let tasks = 0;
  for (const p of players) {
    for (const rec of p.answers) {
      if (rec.kind !== 'task') continue;
      tasks++;
      const controlId = rec.controlIds[0] ?? '';
      let s = stats.get(controlId);
      if (!s) {
        const def = defs.get(controlId);
        s = {
          controlId,
          title: def?.title ?? controlId,
          department: def?.department ?? rec.department,
          major: 0,
          minor: 0,
          tasks: 0,
        };
        stats.set(controlId, s);
      }
      s.tasks++;
      if (rec.nc === 'major') {
        s.major++;
        major++;
      } else if (rec.nc === 'minor') {
        s.minor++;
        minor++;
      }
    }
  }
  const byControl = [...stats.values()].sort(
    (a, b) => b.major - a.major || b.minor - a.minor || a.controlId.localeCompare(b.controlId),
  );
  return { major, minor, tasks, byControl };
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
  const player = input.players[0];
  const agg = player ? aggregatePlayer(player) : null;
  const summary = buildSummary(
    agg ?? {
      id: '',
      name: '',
      palette: 0,
      points: 0,
      correct: 0,
      total: 0,
      tasks: 0,
      incidentTasks: 0,
      totalTimeMs: 0,
      taskTimeMs: 0,
      tasksByDept: Object.fromEntries(DEPARTMENT_IDS.map((d) => [d, 0])) as Record<
        DepartmentId,
        number
      >,
      ncMajor: 0,
      ncMinor: 0,
      criteriaMet: 0,
      criteriaTotal: 0,
    },
  );
  const accuracy = agg ? accuracyOf(agg) : null;
  const controlStats = computeControlStats(input.players, input.controls);
  const nc = computeNc(input.players, input.controls);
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
    medal: medalFor(accuracy, nc.tasks > 0 ? nc.major / nc.tasks : 0),
    accuracy,
    reasoning: agg ? reasoningOf(agg) : null,
    coverage: input.coverage,
    summary,
    deptAccuracy: computeDeptAccuracy(input.players),
    controlStats,
    worstControls: controlStats.filter((c) => c.attempts > 0).slice(0, 3),
    ncMajor: nc.major,
    ncMinor: nc.minor,
    ncByControl: nc.byControl,
    opinion: auditOpinion(nc.major, nc.minor, nc.tasks),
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
