import {
  BASE_POINTS,
  MIN_SEC_PER_EVIDENCE,
  NETWORK_GRACE_MS,
  SPEED_BONUS_FACTOR,
} from '@auditas/shared';
import type { Evidence, Level, TaskKind, Template } from '@auditas/shared';
import { isCorrectAnswer } from './answers';

export interface SubmittedAnswer {
  evidenceId: string;
  given: string | null;
}

export interface GradedItem {
  evidenceId: string;
  given: string | null;
  correct: boolean;
}

/**
 * Califica las respuestas. Lo que no llegó o no corresponde a una evidencia de la
 * tarea cuenta como incorrecto. Con `voided`, se ignoran todas las respuestas.
 */
export function gradeAnswers(
  evidences: readonly Evidence[],
  submitted: readonly SubmittedAnswer[],
  template: Template = 'classify',
  voided = false,
): GradedItem[] {
  const byId = new Map<string, string | null>();
  for (const s of submitted) if (!byId.has(s.evidenceId)) byId.set(s.evidenceId, s.given);
  return evidences.map((ev) => {
    const given = voided ? null : (byId.get(ev.id) ?? null);
    return { evidenceId: ev.id, given, correct: isCorrectAnswer(template, given, ev.answer) };
  });
}

export interface TimingInput {
  startedAt: number;
  submittedAt: number;
  limitMs: number;
}

export interface Timing {
  timeUsedMs: number;
  timedOut: boolean;
  /** Llegó más tarde que el límite más la tolerancia de red: se anulan las respuestas. */
  late: boolean;
}

export function evaluateTiming({ startedAt, submittedAt, limitMs }: TimingInput): Timing {
  const raw = Math.max(0, submittedAt - startedAt);
  return {
    timeUsedMs: Math.min(raw, limitMs),
    timedOut: raw >= limitMs,
    late: raw > limitMs + NETWORK_GRACE_MS,
  };
}

export interface PointsInput {
  level: Level;
  correct: number;
  total: number;
  timeUsedMs: number;
  limitMs: number;
  kind: TaskKind;
}

export interface PointsResult {
  points: number;
  accuracy: number;
  speedBonus: boolean;
}

/** puntos = 100 × d × p × (1 + 0,5 × tr / tL); la práctica no da puntos. */
export function computePoints(input: PointsInput): PointsResult {
  const { level, correct, total, timeUsedMs, limitMs, kind } = input;
  const accuracy = total > 0 ? correct / total : 0;
  if (kind === 'practice') return { points: 0, accuracy, speedBonus: false };

  const secPerEvidence = total > 0 ? timeUsedMs / 1000 / total : 0;
  const eligible = secPerEvidence >= MIN_SEC_PER_EVIDENCE;
  const remaining = eligible ? Math.max(0, limitMs - timeUsedMs) : 0;
  const bonus = 1 + SPEED_BONUS_FACTOR * (limitMs > 0 ? remaining / limitMs : 0);
  return {
    points: Math.round(BASE_POINTS * level * accuracy * bonus),
    accuracy,
    speedBonus: eligible && remaining > 0 && correct > 0,
  };
}
