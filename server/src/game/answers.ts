import type { Answer, Evidence, PublicEvidence } from '@auditas/shared';
import { shuffle } from './draw';
import type { Rng } from './draw';

/** La decisión del jugador se califica sola: tiene que coincidir con la del caso. */
export function isCorrectAnswer(given: string | null, answer: Answer): boolean {
  return given === answer;
}

export interface PresentedEvidence {
  view: PublicEvidence;
  /** Id de la opción de hallazgo correcta en este orden de presentación (solo para el servidor). */
  correctOption: string;
}

const OPTION_IDS = ['a', 'b', 'c', 'd'] as const;

/**
 * Lo que ve el jugador de un caso: la situación, los nombres de los registros y las 4 opciones de
 * hallazgo, todo mezclado (para que ni los registros clave ni la opción correcta ocupen siempre el mismo
 * lugar). Nunca la respuesta, el motivo ni el contenido de los registros.
 */
export function presentEvidence(ev: Evidence, rng: Rng): PresentedEvidence {
  const mixed = shuffle(
    [
      { text: ev.finding, correct: true },
      ...ev.distractors.map((text) => ({ text, correct: false })),
    ],
    rng,
  );
  const options = mixed.map((o, i) => ({ id: OPTION_IDS[i]!, text: o.text }));
  const correctOption = options[mixed.findIndex((o) => o.correct)]!.id;
  return {
    view: {
      id: ev.id,
      text: ev.text,
      records: shuffle(ev.records, rng).map((r) => ({ id: r.id, name: r.name })),
      options,
    },
    correctOption,
  };
}

/** El hallazgo solo cuenta si el jugador eligió la opción correcta. */
export function isCorrectChoice(choice: string | null, correctOption: string | undefined): boolean {
  return choice !== null && choice === correctOption;
}
