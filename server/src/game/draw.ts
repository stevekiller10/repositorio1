import type { Evidence, Level } from '@auditas/shared';

export type Rng = () => number;

/** Fisher-Yates sobre una copia. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export interface DrawInput {
  bank: readonly Evidence[];
  level: Level;
  count: number;
  seen: ReadonlySet<string>;
  rng: Rng;
}

/**
 * Sortea evidencias de un banco:
 * 1. Solo dificultad <= nivel; primero las que el jugador no ha visto.
 * 2. Entre ellas, prefiere el nivel actual y completa con niveles inferiores.
 * 3. Si el banco se agota, reutiliza vistas (sin repetir dentro de la misma tarea).
 * 4. Evita que toda la selección tenga la misma respuesta.
 */
export function drawEvidences({ bank, level, count, seen, rng }: DrawInput): Evidence[] {
  const pool = bank.filter((e) => e.difficulty <= level);
  const candidates = pool.length >= count ? pool : [...bank];
  const ranked = shuffle(candidates, rng)
    .map((e) => ({ e, seen: seen.has(e.id) ? 1 : 0, gap: Math.abs(level - e.difficulty) }))
    .sort((a, b) => a.seen - b.seen || a.gap - b.gap);
  const n = Math.min(count, ranked.length);
  const chosen = ranked.slice(0, n).map((r) => r.e);

  if (n >= 2 && new Set(chosen.map((e) => e.answer)).size === 1) {
    const sameAnswer = chosen[0]!.answer;
    const replacement = ranked.slice(n).find((r) => r.e.answer !== sameAnswer);
    if (replacement) chosen[chosen.length - 1] = replacement.e;
  }
  return shuffle(chosen, rng);
}
