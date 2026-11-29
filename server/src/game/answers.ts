import type { Answer, Evidence, PublicEvidence } from '@auditas/shared';
import { shuffle } from './draw';
import type { Rng } from './draw';

/** La decisión del jugador se califica sola: tiene que coincidir con la del caso. */
export function isCorrectAnswer(given: string | null, answer: Answer): boolean {
  return given === answer;
}

/**
 * Lo que ve el jugador de un caso: la situación y los nombres de los registros (mezclados, para
 * que los clave no estén siempre primero). Nunca la respuesta, el motivo ni el contenido de los registros.
 */
export function presentEvidence(ev: Evidence, rng: Rng): PublicEvidence {
  return {
    id: ev.id,
    text: ev.text,
    records: shuffle(ev.records, rng).map((r) => ({ id: r.id, name: r.name })),
  };
}
