import { describe, expect, it } from 'vitest';
import type { Answer, Evidence } from '@auditas/shared';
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
import { aggregatePlayer, buildSummary, medalFor } from '../src/game/summary';
import type { Player } from '../src/room/types';

// Generador pseudoaleatorio determinista para pruebas
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const ev = (id: string, difficulty: 1 | 2 | 3, answer: Answer): Evidence => ({
  id,
  text: `Caso ${id}`,
  answer,
  difficulty,
  why: 'motivo',
  finding: 'hallazgo correcto',
  distractors: ['falso uno', 'falso dos', 'falso tres'],
  records: [
    { id: 'r1', name: 'Registro 1', detail: 'detalle 1', key: true },
    { id: 'r2', name: 'Registro 2', detail: 'detalle 2' },
    { id: 'r3', name: 'Registro 3', detail: 'detalle 3' },
  ],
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
    const graded = gradeAnswers(
      evs,
      [
        { evidenceId: 'a1', given: 'conformidad' },
        { evidenceId: 'a2', given: 'conformidad' },
        { evidenceId: 'zzz', given: 'conformidad' },
      ],
      new Map(),
    );
    expect(graded.map((g) => g.correct)).toEqual([true, false, false]);
    expect(graded[2]!.given).toBeNull();
  });

  it('el hallazgo solo cuenta si se eligió la opción correcta y la decisión también lo fue', () => {
    const graded = gradeAnswers(
      BANK.slice(0, 3),
      [
        { evidenceId: 'a1', given: 'conformidad', choice: 'b' },
        { evidenceId: 'a2', given: 'conformidad', choice: 'c' },
        { evidenceId: 'a3', given: 'conformidad', choice: 'a' },
      ],
      new Map([
        ['a1', 'b'],
        ['a2', 'c'],
        ['a3', 'd'],
      ]),
    );
    // a1: decisión y hallazgo bien; a2: hallazgo bien pero decisión mal; a3: decisión bien, hallazgo mal.
    expect(graded.map((g) => g.findingOk)).toEqual([true, false, false]);
  });

  it('con respuestas anuladas todo es incorrecto', () => {
    const graded = gradeAnswers(
      BANK.slice(0, 2),
      [{ evidenceId: 'a1', given: 'conformidad', choice: 'a' }],
      new Map([['a1', 'a']]),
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
  const T = targetTotalFor(25, 10);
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
    const incidents = createIncidents([360, 780]);
    expect(incidentToStart(incidents, 359)).toBeNull();
    const first = incidentToStart(incidents, 360)!;
    expect(first.id).toBe(1);
    startIncident(first, 1000, 90_000);
    expect(incidentToStart(incidents, 800)).toBeNull();
    failIncident(first);
    expect(incidentToStart(incidents, 800)?.id).toBe(2);
  });

  it('se resuelve con 3 jugadores distintos y no duplica participantes', () => {
    const [inc] = createIncidents([360]);
    startIncident(inc!, 0, 90_000);
    expect(registerParticipation(inc!, 'a', 1000, 3).outcome).toBe('joined');
    expect(registerParticipation(inc!, 'a', 2000, 3).outcome).toBe('duplicate');
    expect(registerParticipation(inc!, 'b', 3000, 3).resolved).toBe(false);
    const last = registerParticipation(inc!, 'c', 4000, 3);
    expect(last.resolved).toBe(true);
    expect(inc!.success).toBe(true);
    expect(registerParticipation(inc!, 'd', 5000).outcome).toBe('closed');
  });

  it('la ventana vencida no admite participaciones', () => {
    const [inc] = createIncidents([360]);
    startIncident(inc!, 0, 90_000);
    expect(hasExpired(inc!, 91_000)).toBe(true);
    expect(registerParticipation(inc!, 'a', 91_000, 3).outcome).toBe('closed');
  });
});

describe('resumen de la auditoría', () => {
  const player = (
    items: { correct: boolean; ok?: boolean }[],
    nc: 'none' | 'minor' | 'major' = 'none',
  ): Player => ({
    id: 'p',
    token: 't',
    name: 'Ana',
    palette: 0,
    connected: true,
    stage: 'playing',
    department: null,
    tasksCompleted: 1,
    level: 1,
    points: 120,
    seenEvidenceIds: new Set(),
    incidentsJoined: 0,
    joinedIncidentIds: [],
    practiceDone: true,
    disconnections: 0,
    open: null,
    answers: [
      {
        taskId: 't1',
        controlIds: ['A.5.2'],
        department: 'seguridad',
        template: 'case',
        level: 1,
        kind: 'task',
        startedAt: 0,
        submittedAt: 10_000,
        timeUsedMs: 10_000,
        timedOut: false,
        pointsAwarded: 120,
        nc,
        items: items.map((it, k) => ({
          evidenceId: `e${k}`,
          controlId: 'A.5.2',
          text: 'caso',
          given: it.correct ? 'conformidad' : 'no_aplica',
          answer: 'conformidad',
          correct: it.correct,
          choice: null,
          findingOk: it.ok === true,
        })),
      },
    ],
  });

  it('cuenta decisiones correctas y razonamiento solo de los casos con decisión acertada', () => {
    const s = buildSummary(
      aggregatePlayer(
        player([
          { correct: true, ok: true },
          { correct: true, ok: false },
          { correct: false, ok: true },
        ]),
      ),
    );
    expect(s.accuracy).toBeCloseTo(2 / 3);
    expect(s.reasoning).toBeCloseTo(1 / 2);
    expect(s.tasks).toBe(1);
    expect(s.tasksByDept.seguridad).toBe(1);
  });

  it('sin decisiones acertadas el razonamiento queda sin dato', () => {
    const s = buildSummary(aggregatePlayer(player([{ correct: false }])));
    expect(s.reasoning).toBeNull();
  });

  it('cuenta las no conformidades por tarea', () => {
    expect(buildSummary(aggregatePlayer(player([{ correct: false }], 'major'))).ncMajor).toBe(1);
    expect(buildSummary(aggregatePlayer(player([{ correct: false }], 'minor'))).ncMinor).toBe(1);
  });

  it('la medalla depende de la precisión y de las no conformidades mayores', () => {
    expect(medalFor(0.85)).toBe('oro');
    expect(medalFor(0.84)).toBe('plata');
    expect(medalFor(0.7)).toBe('plata');
    expect(medalFor(0.69)).toBe('bronce');
    expect(medalFor(null)).toBe('bronce');
  });
});
