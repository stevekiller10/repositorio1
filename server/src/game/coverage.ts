import { DEPARTMENT_IDS, INCIDENT_BONUS_RATIO, TASKS_PER_PLAYER_TARGET } from '@auditas/shared';
import type { CoverageInfo, DepartmentId } from '@auditas/shared';

export function targetTotalFor(
  playersAtStart: number,
  tasksPerPlayer: number = TASKS_PER_PLAYER_TARGET,
): number {
  return Math.max(1, playersAtStart) * tasksPerPlayer;
}

/** La meta se reparte por igual entre los departamentos; el resto va a los primeros. */
export function departmentTargets(total: number): Record<DepartmentId, number> {
  const base = Math.floor(total / DEPARTMENT_IDS.length);
  let extra = total - base * DEPARTMENT_IDS.length;
  const targets = {} as Record<DepartmentId, number>;
  for (const d of DEPARTMENT_IDS) {
    targets[d] = base + (extra > 0 ? 1 : 0);
    if (extra > 0) extra--;
  }
  return targets;
}

export function incidentBonusFor(total: number): number {
  return Math.round(INCIDENT_BONUS_RATIO * total);
}

export interface CoverageInput {
  completed: Record<DepartmentId, number>;
  targets: Record<DepartmentId, number>;
  bonusTasks: number;
  targetTotal: number;
}

/** cobertura = min(1, (Σ min(completadas_d, meta_d) + bono) / T) */
export function computeCoverage(input: CoverageInput): CoverageInfo {
  const { completed, targets, bonusTasks, targetTotal } = input;
  let capped = 0;
  const byDept = {} as Record<DepartmentId, number>;
  for (const d of DEPARTMENT_IDS) {
    const used = Math.min(completed[d], targets[d]);
    capped += used;
    byDept[d] = targets[d] > 0 ? Math.min(1, used / targets[d]) : targetTotal > 0 ? 1 : 0;
  }
  const total = targetTotal > 0 ? Math.min(1, (capped + bonusTasks) / targetTotal) : 0;
  return { byDept, total };
}
