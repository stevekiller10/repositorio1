import { describe, expect, it } from 'vitest';
import { defaultGameSettings, gameSettingsSchema } from '@auditas/shared';
import type { GameSettings } from '@auditas/shared';

describe('validación de la configuración', () => {
  it('los valores por defecto son válidos y coinciden con las reglas del diseño', () => {
    const d = defaultGameSettings();
    expect(gameSettingsSchema.safeParse(d).success).toBe(true);
    expect(d.matchSeconds).toBe(2700);
    expect(d.levels[1]).toEqual({ n: 2, seconds: 200 });
    expect(d.levels[3]).toEqual({ n: 3, seconds: 300 });
    expect(d.incidents.startsSec).toEqual([900, 1900]);
  });

  it('una duración distinta reparte los incidentes en la misma proporción', () => {
    const d = defaultGameSettings(900);
    expect(d.matchSeconds).toBe(900);
    expect(d.incidents.startsSec).toEqual([300, 633]);
    expect(gameSettingsSchema.safeParse(d).success).toBe(true);
  });

  it.each([
    ['duración fuera de rango', (s: GameSettings) => (s.matchSeconds = 10)],
    ['máximo de auditorías 0', (s: GameSettings) => (s.maxPlayers = 0)],
    ['casos decimales', (s: GameSettings) => (s.levels[2].n = 2.5)],
    ['tiempo demasiado corto', (s: GameSettings) => (s.levels[3].seconds = 2)],
    [
      'nivel 3 antes que el 2',
      (s: GameSettings) => (s.levelThresholds = { advanced: 6, critical: 6 }),
    ],
    ['incidentes desordenados', (s: GameSettings) => (s.incidents.startsSec = [500, 100])],
    ['incidente fuera de la auditoría', (s: GameSettings) => (s.incidents.startsSec = [2699])],
    [
      'demasiados incidentes',
      (s: GameSettings) => (s.incidents.startsSec = [30, 60, 90, 120, 150]),
    ],
    ['valor no numérico', (s: GameSettings) => (s.maxPlayers = NaN)],
  ])('rechaza: %s', (_name, mutate) => {
    const s = defaultGameSettings();
    mutate(s);
    expect(gameSettingsSchema.safeParse(s).success).toBe(false);
  });

  it('permite una auditoría sin incidentes', () => {
    const s = defaultGameSettings();
    s.incidents.startsSec = [];
    expect(gameSettingsSchema.safeParse(s).success).toBe(true);
  });
});
