import { describe, expect, it } from 'vitest';
import { medalFor } from '../src/game/summary';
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
    expect(classifyNc([item(true), item(true), item(true)])).toBe('none');
  });

  it('con 2 casos, un error es menor y dos son mayor', () => {
    expect(classifyNc([item(true), item(false, 'no_aplica')])).toBe('minor');
    expect(classifyNc([item(false, 'no_aplica'), item(false, 'no_aplica')])).toBe('major');
  });

  it('con 3 casos, un error es menor y dos pasan de la mitad: mayor', () => {
    expect(classifyNc([item(true), item(true), item(false, 'no_aplica')])).toBe('minor');
    expect(classifyNc([item(true), item(false, 'no_aplica'), item(false, 'no_aplica')])).toBe(
      'major',
    );
  });

  it('no responder nada es mayor', () => {
    expect(classifyNc([item(false, null), item(true, null)])).toBe('major');
    expect(classifyNc([item(false, null), item(false, null), item(false, null)])).toBe('major');
  });

  it('dar por conforme un incumplimiento real es mayor aunque sea un solo error', () => {
    const missed = item(false, 'conformidad', 'no_conformidad');
    expect(classifyNc([item(true), item(true), item(true), item(true), missed])).toBe('major');
    // El error contrario (acusar de más) sigue siendo menor.
    const falseAlarm = item(false, 'no_conformidad', 'conformidad');
    expect(classifyNc([item(true), item(true), item(true), item(true), falseAlarm])).toBe('minor');
  });

  it('la penalización de puntos es mayor para la no conformidad mayor', () => {
    expect(ncPenalty('none')).toBe(0);
    expect(ncPenalty('minor')).toBeGreaterThan(0);
    expect(ncPenalty('major')).toBeGreaterThan(ncPenalty('minor'));
  });

  it('el dictamen depende de la parte de tareas con no conformidad', () => {
    expect(auditOpinion(0, 0, 20)).toBe('conforme');
    expect(auditOpinion(1, 5, 20)).toBe('conforme');
    expect(auditOpinion(2, 4, 20)).toBe('observaciones');
    expect(auditOpinion(0, 8, 20)).toBe('observaciones');
    expect(auditOpinion(4, 0, 20)).toBe('no_conforme');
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
