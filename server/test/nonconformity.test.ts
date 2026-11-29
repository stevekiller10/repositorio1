import { describe, expect, it } from 'vitest';
import { medalFor } from '../src/game/awards';
import { auditOpinion, classifyNc, ncPenalty } from '../src/game/nonconformity';

const item = (
  correct: boolean,
  given: string | null = 'no_conformidad',
  answer = 'no_conformidad',
) => ({
  correct,
  given,
  answer,
});

describe('no conformidades', () => {
  it('sin errores no hay no conformidad', () => {
    expect(classifyNc('classify', [item(true), item(true), item(true)])).toBe('none');
  });

  it('un error en 3 evidencias es menor; dos son mayor', () => {
    expect(classifyNc('classify', [item(true), item(true), item(false, 'no_aplica')])).toBe(
      'minor',
    );
    expect(
      classifyNc('classify', [item(true), item(false, 'no_aplica'), item(false, 'no_aplica')]),
    ).toBe('major');
  });

  it('un error en 5 evidencias es menor; dos pasan del tercio y son mayor', () => {
    const base = [item(true), item(true), item(true), item(true)];
    expect(classifyNc('table_review', [...base, item(false, 't1')])).toBe('minor');
    expect(
      classifyNc('table_review', [...base.slice(0, 3), item(false, 't1'), item(false, 't2')]),
    ).toBe('major');
  });

  it('no responder nada es mayor', () => {
    expect(classifyNc('sequence', [item(false, null), item(true, null)])).toBe('major');
    expect(classifyNc('sequence', [item(false, null), item(false, null), item(false, null)])).toBe(
      'major',
    );
  });

  it('dar por conforme un incumplimiento real es mayor aunque sea un solo error', () => {
    const missed = item(false, 'conformidad', 'no_conformidad');
    expect(classifyNc('classify', [item(true), item(true), item(true), item(true), missed])).toBe(
      'major',
    );
    // El error contrario (acusar de más) sigue siendo menor.
    const falseAlarm = item(false, 'no_conformidad', 'conformidad');
    expect(
      classifyNc('classify', [item(true), item(true), item(true), item(true), falseAlarm]),
    ).toBe('minor');
    // En otras plantillas esa regla no aplica.
    expect(classifyNc('matrix', [item(true), item(true), item(true), item(true), missed])).toBe(
      'minor',
    );
  });

  it('la penalización de puntos es mayor para la no conformidad mayor', () => {
    expect(ncPenalty('none')).toBe(0);
    expect(ncPenalty('minor')).toBeGreaterThan(0);
    expect(ncPenalty('major')).toBeGreaterThan(ncPenalty('minor'));
  });

  it('el dictamen depende de la parte de tareas con no conformidad', () => {
    expect(auditOpinion(0, 0, 100)).toBe('conforme');
    expect(auditOpinion(5, 25, 100)).toBe('conforme');
    expect(auditOpinion(6, 10, 100)).toBe('observaciones');
    expect(auditOpinion(0, 40, 100)).toBe('observaciones');
    expect(auditOpinion(16, 0, 100)).toBe('no_conforme');
    expect(auditOpinion(0, 0, 0)).toBe('observaciones');
  });

  it('la medalla pide precisión y pocas no conformidades mayores', () => {
    expect(medalFor(0.9, 0.05)).toBe('oro');
    expect(medalFor(0.9, 0.1)).toBe('plata');
    expect(medalFor(0.9, 0.2)).toBe('bronce');
    expect(medalFor(0.75, 0.15)).toBe('plata');
    expect(medalFor(0.75, 0.2)).toBe('bronce');
  });
});
