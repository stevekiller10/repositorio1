import { AUDIT_OPINION_RULES, NC_RULES } from '@auditas/shared';
import type { AuditOpinion, NcLevel, Template } from '@auditas/shared';

export interface NcItem {
  correct: boolean;
  given: string | null;
  answer: string;
}

/**
 * No conformidad de una tarea terminada:
 * - ninguna: todo correcto;
 * - mayor: se erró más de un tercio de las evidencias, no se respondió nada, o (en `classify`)
 *   se dio por conforme algo que en realidad incumplía (un hallazgo real sin detectar);
 * - menor: cualquier otro error.
 */
export function classifyNc(template: Template, items: readonly NcItem[]): NcLevel {
  const total = items.length;
  const wrong = items.filter((i) => !i.correct).length;
  if (total === 0 || wrong === 0) return 'none';
  if (items.every((i) => i.given === null)) return 'major';
  if (wrong / total > NC_RULES.minorMaxWrongShare) return 'major';
  if (
    template === 'classify' &&
    items.some((i) => !i.correct && i.answer === 'no_conformidad' && i.given === 'conformidad')
  ) {
    return 'major';
  }
  return 'minor';
}

export function ncPenalty(level: NcLevel): number {
  return level === 'major'
    ? NC_RULES.penalty.major
    : level === 'minor'
      ? NC_RULES.penalty.minor
      : 0;
}

/** Dictamen del equipo según la parte de tareas con no conformidad mayor y menor. */
export function auditOpinion(major: number, minor: number, tasks: number): AuditOpinion {
  if (tasks === 0) return 'observaciones';
  const majorShare = major / tasks;
  const minorShare = minor / tasks;
  if (majorShare > AUDIT_OPINION_RULES.noConformeMajor) return 'no_conforme';
  if (
    majorShare <= AUDIT_OPINION_RULES.conformeMaxMajor &&
    minorShare <= AUDIT_OPINION_RULES.conformeMaxMinor
  ) {
    return 'conforme';
  }
  return 'observaciones';
}
