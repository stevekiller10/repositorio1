import type { Evidence, PublicEvidence, Template } from '@auditas/shared';
import { shuffle } from './draw';
import type { Rng } from './draw';

/**
 * Codificación de las respuestas (todo viaja como texto):
 *  - classify / recognize: la categoría o el id del control.
 *  - matrix:        "fila:control;fila:control" (ordenado por id de fila).
 *  - table_review / hotspots: ids marcados separados por coma (ordenados; vacío = ninguno).
 *  - sequence:      ids de los pasos en orden, separados por ">".
 */

const splitClean = (value: string, sep: string): string[] =>
  value
    .split(sep)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

/** Forma canónica de una respuesta, para compararla sin importar el orden de captura. */
export function normalizeAnswer(template: Template, value: string): string {
  switch (template) {
    case 'matrix': {
      const pairs = splitClean(value, ';').map((p) => {
        const [row = '', option = ''] = p.split(':');
        return `${row.trim()}:${option.trim()}`;
      });
      return pairs.sort().join(';');
    }
    case 'table_review':
    case 'hotspots':
      return [...new Set(splitClean(value, ','))].sort().join(',');
    case 'sequence':
      return splitClean(value, '>').join('>');
    default:
      return value;
  }
}

export function isCorrectAnswer(template: Template, given: string | null, answer: string): boolean {
  if (given === null) return false;
  return normalizeAnswer(template, given) === normalizeAnswer(template, answer);
}

/** Lo que ve el jugador de una evidencia: nunca incluye la respuesta ni el motivo. */
export function presentEvidence(template: Template, ev: Evidence, rng: Rng): PublicEvidence {
  const base: PublicEvidence = {
    id: ev.id,
    text: ev.text,
    // El control es el contexto de la evidencia; en recognize y matrix sería la respuesta.
    ...(ev.controlId && template !== 'recognize' && template !== 'matrix'
      ? { controlId: ev.controlId }
      : {}),
  };
  switch (template) {
    case 'recognize':
      return { ...base, options: ev.options };
    case 'matrix':
      return { ...base, options: ev.options, rows: ev.rows };
    case 'table_review':
      return { ...base, table: ev.table };
    case 'hotspots':
      return { ...base, spots: ev.spots };
    case 'sequence': {
      const steps = ev.steps ?? [];
      let mixed = shuffle(steps, rng);
      // Con pocos pasos el azar puede dejarlos en su orden: se rota uno para no regalar la respuesta.
      if (steps.length > 1 && mixed.every((s, i) => s.id === steps[i]!.id)) {
        mixed = [...mixed.slice(1), mixed[0]!];
      }
      return { ...base, steps: mixed };
    }
    default:
      return base;
  }
}

const NONE = 'Ninguna';
const UNANSWERED = 'Sin respuesta';

/** Texto legible de una respuesta de las plantillas con varias partes (para el resultado y el Excel). */
export function describeAnswer(
  template: Template,
  ev: Evidence,
  value: string | null,
  controlName: (id: string) => string = (id) => id,
): string | undefined {
  if (template === 'classify') return undefined;
  if (value === null) return UNANSWERED;
  // El jugador ve el nombre del control, nunca su número.
  if (template === 'recognize') return controlName(value);

  switch (template) {
    case 'matrix': {
      const byRow = new Map(
        splitClean(value, ';').map((p) => {
          const [row = '', option = ''] = p.split(':');
          return [row.trim(), option.trim()] as const;
        }),
      );
      return (ev.rows ?? [])
        .map((r) => {
          const option = byRow.get(r.id);
          return `${r.label} → ${option ? controlName(option) : '—'}`;
        })
        .join('\n');
    }
    case 'table_review': {
      const marked = new Set(splitClean(value, ','));
      const names = (ev.table?.rows ?? []).filter((r) => marked.has(r.id)).map((r) => r.cells[0]);
      return names.length > 0 ? names.join(', ') : NONE;
    }
    case 'hotspots': {
      const marked = new Set(splitClean(value, ','));
      const names = (ev.spots ?? []).filter((s) => marked.has(s.id)).map((s) => s.name);
      return names.length > 0 ? names.join(', ') : NONE;
    }
    case 'sequence': {
      const labels = new Map((ev.steps ?? []).map((s) => [s.id, s.label]));
      const ids = splitClean(value, '>');
      return ids.length > 0
        ? ids.map((id, i) => `${i + 1}. ${labels.get(id) ?? id}`).join('\n')
        : UNANSWERED;
    }
    default:
      return undefined;
  }
}
