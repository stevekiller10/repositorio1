import { describe, expect, it } from 'vitest';
import type { Evidence } from '@auditas/shared';
import { levelFor } from '../src/game/levels';
import { drawEvidences } from '../src/game/draw';
import { computePoints, evaluateTiming, gradeAnswers } from '../src/game/scoring';
import {
  computeCoverage,
  departmentTargets,
  incidentBonusFor,
  targetTotalFor,
} from '../src/game/coverage';
import {
  createIncidents,
  failIncident,
  hasExpired,
  incidentToStart,
  registerParticipation,
  startIncident,
} from '../src/game/incidents';
import { aggregatePlayer, computeAwards, medalFor, rankPlayers } from '../src/game/awards';
import type { Player } from '../src/room/types';

// Generador pseudoaleatorio determinista para pruebas
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const ev = (id: string, difficulty: 1 | 2 | 3, answer: string): Evidence => ({
  id,
  text: `Evidencia ${id}`,
  answer,
  difficulty,
  why: 'motivo',
  validated: false,
});

const BANK: Evidence[] = [
  ev('a1', 1, 'conformidad'),
  ev('a2', 1, 'no_conformidad'),
  ev('a3', 1, 'conformidad'),
  ev('b1', 2, 'no_conformidad'),
  ev('b2', 2, 'conformidad'),
  ev('b3', 2, 'no_aplica'),
  ev('c1', 3, 'no_conformidad'),
  ev('c2', 3, 'conformidad'),
];

describe('levels', () => {
  it('respeta los límites de nivel (3, 4, 7, 8 tareas)', () => {
    expect(levelFor(0)).toBe(1);
    expect(levelFor(3)).toBe(1);
    expect(levelFor(4)).toBe(2);
    expect(levelFor(7)).toBe(2);
    expect(levelFor(8)).toBe(3);
    expect(levelFor(20)).toBe(3);
  });
});

describe('draw', () => {
  it('no repite evidencias vistas mientras queden sin ver', () => {
    const seen = new Set(['a1', 'a2']);
    for (let i = 0; i < 30; i++) {
      const out = drawEvidences({ bank: BANK, level: 2, count: 4, seen, rng: seeded(i + 1) });
      expect(out).toHaveLength(4);
      expect(out.some((e) => seen.has(e.id))).toBe(false);
    }
  });

  it('solo usa dificultad igual o menor al nivel y prefiere el nivel actual', () => {
    for (let i = 0; i < 30; i++) {
      const lvl1 = drawEvidences({
        bank: BANK,
        level: 1,
        count: 3,
        seen: new Set(),
        rng: seeded(i),
      });
      expect(lvl1.every((e) => e.difficulty === 1)).toBe(true);
      const lvl3 = drawEvidences({
        bank: BANK,
        level: 3,
        count: 5,
        seen: new Set(),
        rng: seeded(i),
      });
      expect(lvl3.filter((e) => e.difficulty === 3)).toHaveLength(2);
      expect(new Set(lvl3.map((e) => e.id)).size).toBe(5);
    }
  });

  it('evita que todas las respuestas sean iguales', () => {
    const bank = [
      ev('x1', 1, 'conformidad'),
      ev('x2', 1, 'conformidad'),
      ev('x3', 1, 'conformidad'),
      ev('x4', 1, 'no_conformidad'),
    ];
    for (let i = 0; i < 40; i++) {
      const out = drawEvidences({ bank, level: 1, count: 3, seen: new Set(), rng: seeded(i + 7) });
      expect(new Set(out.map((e) => e.answer)).size).toBeGreaterThan(1);
    }
  });

  it('reutiliza vistas cuando el banco se agota, sin repetir dentro de la tarea', () => {
    const seen = new Set(BANK.map((e) => e.id));
    const out = drawEvidences({ bank: BANK, level: 2, count: 4, seen, rng: seeded(3) });
    expect(out).toHaveLength(4);
    expect(new Set(out.map((e) => e.id)).size).toBe(4);
  });
});

describe('scoring', () => {
  const base = { level: 2 as const, correct: 4, total: 4, limitMs: 60_000, kind: 'task' as const };

  it('aplica 100 × d × p × (1 + 0,5 × tr / tL)', () => {
    // 20 s usados de 60 -> tr = 40 s -> bono = 1 + 0.5 * 40/60
    const r = computePoints({ ...base, timeUsedMs: 20_000 });
    expect(r.points).toBe(Math.round(100 * 2 * 1 * (1 + (0.5 * 40) / 60)));
    expect(r.speedBonus).toBe(true);
  });

  it('sin tiempo restante no hay bono', () => {
    expect(computePoints({ ...base, timeUsedMs: 60_000 }).points).toBe(200);
  });

  it('sin bono de velocidad por debajo de 0,8 s por evidencia', () => {
    const r = computePoints({ ...base, timeUsedMs: 2_000 }); // 0,5 s por evidencia
    expect(r.points).toBe(200);
    expect(r.speedBonus).toBe(false);
  });

  it('la precisión escala los puntos y la práctica da 0', () => {
    expect(computePoints({ ...base, correct: 2, timeUsedMs: 60_000 }).points).toBe(100);
    expect(computePoints({ ...base, kind: 'practice', timeUsedMs: 10_000 }).points).toBe(0);
  });

  it('las no respondidas o fuera de las evidencias cuentan como incorrectas', () => {
    const evs = BANK.slice(0, 3);
    const graded = gradeAnswers(evs, [
      { evidenceId: 'a1', given: 'conformidad' },
      { evidenceId: 'a2', given: 'conformidad' },
      { evidenceId: 'zzz', given: 'conformidad' },
    ]);
    expect(graded.map((g) => g.correct)).toEqual([true, false, false]);
    expect(graded[2]!.given).toBeNull();
  });

  it('con respuestas anuladas todo es incorrecto', () => {
    const graded = gradeAnswers(
      BANK.slice(0, 2),
      [{ evidenceId: 'a1', given: 'conformidad' }],
      'classify',
      true,
    );
    expect(graded.every((g) => !g.correct)).toBe(true);
  });

  it('tolera 2 s de red y anula lo que llega mucho más tarde', () => {
    const t = (submittedAt: number) =>
      evaluateTiming({ startedAt: 0, submittedAt, limitMs: 60_000 });
    expect(t(30_000)).toMatchObject({ timeUsedMs: 30_000, timedOut: false, late: false });
    expect(t(61_500)).toMatchObject({ timeUsedMs: 60_000, timedOut: true, late: false });
    expect(t(63_000).late).toBe(true);
  });
});

describe('coverage', () => {
  const T = targetTotalFor(25);
  const targets = departmentTargets(T);

  it('reparte la meta por igual entre los 4 departamentos y suma T', () => {
    expect(T).toBe(250);
    expect(targets).toEqual({ tecnologia: 63, seguridad: 63, operaciones: 62, gerencia: 62 });
    expect(Object.values(targets).reduce((a, b) => a + b, 0)).toBe(T);
    expect(departmentTargets(40)).toEqual({
      tecnologia: 10,
      seguridad: 10,
      operaciones: 10,
      gerencia: 10,
    });
  });

  it('el exceso en un departamento no suma cobertura', () => {
    const cov = computeCoverage({
      completed: { tecnologia: 150, seguridad: 0, operaciones: 0, gerencia: 0 },
      targets,
      bonusTasks: 0,
      targetTotal: T,
    });
    expect(cov.byDept.tecnologia).toBe(1);
    expect(cov.total).toBeCloseTo(63 / T);
  });

  it('el bono de incidentes suma y llega al 100 %', () => {
    expect(incidentBonusFor(T)).toBe(8);
    const full = computeCoverage({
      completed: { tecnologia: 63, seguridad: 63, operaciones: 62, gerencia: 54 },
      targets,
      bonusTasks: 8,
      targetTotal: T,
    });
    expect(full.total).toBe(1);
    const over = computeCoverage({
      completed: { tecnologia: 63, seguridad: 63, operaciones: 62, gerencia: 62 },
      targets,
      bonusTasks: 16,
      targetTotal: T,
    });
    expect(over.total).toBe(1);
  });
});

describe('incidents', () => {
  it('empieza en el minuto indicado y solo uno a la vez', () => {
    const incidents = createIncidents([180, 360]);
    expect(incidentToStart(incidents, 179)).toBeNull();
    const first = incidentToStart(incidents, 180)!;
    expect(first.id).toBe(1);
    startIncident(first, 1000, 90_000);
    expect(incidentToStart(incidents, 400)).toBeNull();
    failIncident(first);
    expect(incidentToStart(incidents, 400)?.id).toBe(2);
  });

  it('se resuelve con 3 jugadores distintos y no duplica participantes', () => {
    const [inc] = createIncidents([360]);
    startIncident(inc!, 0, 90_000);
    expect(registerParticipation(inc!, 'a', 1000).outcome).toBe('joined');
    expect(registerParticipation(inc!, 'a', 2000).outcome).toBe('duplicate');
    expect(registerParticipation(inc!, 'b', 3000).resolved).toBe(false);
    const last = registerParticipation(inc!, 'c', 4000);
    expect(last.resolved).toBe(true);
    expect(inc!.success).toBe(true);
    expect(registerParticipation(inc!, 'd', 5000).outcome).toBe('closed');
  });

  it('la ventana vencida no admite participaciones', () => {
    const [inc] = createIncidents([360]);
    startIncident(inc!, 0, 90_000);
    expect(hasExpired(inc!, 91_000)).toBe(true);
    expect(registerParticipation(inc!, 'a', 91_000).outcome).toBe('closed');
  });
});

describe('awards', () => {
  const mkPlayer = (
    id: string,
    points: number,
    answers: {
      correct: number;
      total: number;
      ms: number;
      dept?: 'tecnologia' | 'seguridad' | 'operaciones' | 'gerencia';
      nc?: 'none' | 'minor' | 'major';
    }[],
    incidentsJoined = 0,
  ): Player => ({
    id,
    token: id,
    name: id,
    palette: 0,
    connected: true,
    stage: 'playing',
    department: null,
    tasksCompleted: answers.length,
    level: 1,
    points,
    seenEvidenceIds: new Set(),
    incidentsJoined,
    joinedIncidentIds: [],
    practiceDone: true,
    disconnections: 0,
    open: null,
    answers: answers.map((a, i) => ({
      taskId: `t${i}`,
      controlIds: ['A.8.2'],
      department: a.dept ?? 'tecnologia',
      template: 'classify',
      level: 1,
      kind: 'task',
      startedAt: 0,
      submittedAt: a.ms,
      timeUsedMs: a.ms,
      timedOut: false,
      pointsAwarded: 0,
      nc: a.nc ?? 'none',
      items: Array.from({ length: a.total }, (_, k) => ({
        evidenceId: `e${i}-${k}`,
        controlId: 'A.8.2',
        text: 't',
        given: k < a.correct ? 'no_conformidad' : null,
        answer: 'no_conformidad',
        correct: k < a.correct,
      })),
    })),
  });

  it('desempata por precisión y luego por menor tiempo', () => {
    const a = aggregatePlayer(mkPlayer('a', 500, [{ correct: 3, total: 4, ms: 20_000 }]));
    const b = aggregatePlayer(mkPlayer('b', 500, [{ correct: 4, total: 4, ms: 40_000 }]));
    const c = aggregatePlayer(mkPlayer('c', 500, [{ correct: 4, total: 4, ms: 30_000 }]));
    expect(rankPlayers([a, b, c]).map((x) => x.id)).toEqual(['c', 'b', 'a']);
  });

  it('los premios sin candidato quedan sin ganador', () => {
    const none = aggregatePlayer(mkPlayer('solo', 100, [{ correct: 1, total: 3, ms: 10_000 }]));
    const awards = computeAwards([none]);
    const byId = Object.fromEntries(awards.map((a) => [a.id, a.playerId]));
    expect(byId.eagle_eye).toBe('solo'); // acertó 1 "no cumple"
    expect(byId.lightning).toBeNull(); // pocas tareas y precisión baja
    expect(byId.all_terrain).toBeNull(); // no hizo los 4 departamentos
    expect(byId.sniper).toBeNull();
    expect(byId.team_spirit).toBeNull();
  });

  it('asigna Todoterreno, Francotirador y Espíritu de equipo', () => {
    const dept = ['tecnologia', 'seguridad', 'operaciones', 'gerencia'] as const;
    const star = mkPlayer(
      'star',
      900,
      Array.from({ length: 8 }, (_, i) => ({
        correct: 4,
        total: 4,
        ms: 20_000,
        dept: dept[i % 4],
      })),
      2,
    );
    const other = mkPlayer(
      'other',
      700,
      Array.from({ length: 9 }, () => ({ correct: 2, total: 4, ms: 25_000 })),
      1,
    );
    const awards = computeAwards([aggregatePlayer(star), aggregatePlayer(other)]);
    const byId = Object.fromEntries(awards.map((a) => [a.id, a.playerId]));
    expect(byId.all_terrain).toBe('star');
    expect(byId.sniper).toBe('star');
    expect(byId.team_spirit).toBe('star');
    expect(byId.lightning).toBe('star');
  });

  it('la medalla depende de la precisión del equipo', () => {
    expect(medalFor(0.85)).toBe('oro');
    expect(medalFor(0.84)).toBe('plata');
    expect(medalFor(0.7)).toBe('plata');
    expect(medalFor(0.69)).toBe('bronce');
    expect(medalFor(null)).toBe('bronce');
  });
});
