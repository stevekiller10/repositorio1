import { EventEmitter } from 'node:events';
import { randomBytes, randomUUID } from 'node:crypto';
import {
  AVATAR_PALETTE_COUNT,
  DEPARTMENT_IDS,
  INCIDENT_DEPARTMENT,
  INCIDENT_PLAYERS_NEEDED,
  INCIDENT_TASK,
  REASONING_POINTS,
  RECORD_QUERY_LIMIT,
  INCIDENT_STARTS_SEC,
  INSTANCE_AUTOCLOSE_MS,
  MATCH_SECONDS,
  NAME_MAX_LENGTH,
  PRACTICE,
  defaultGameSettings,
} from '@auditas/shared';
import type {
  AckResponse,
  CoverageInfo,
  DepartmentId,
  Evidence,
  AssessPayload,
  AssessResult,
  FacilitatorAction,
  FacilitatorPlayer,
  GameSettings,
  IncidentPublic,
  NcLevel,
  InspectPayload,
  PlayerStage,
  PublicState,
  RecordOpened,
  Report,
  ResultItem,
  SelfState,
  TaskCard,
  TaskDef,
  TaskInstancePublic,
  TaskKind,
  TaskResult,
  TaskSubmitPayload,
} from '@auditas/shared';
import type { Content } from '../content/loader';
import { fail, ok } from '../errors';
import { presentEvidence } from '../game/answers';
import { drawEvidences } from '../game/draw';
import type { Rng } from '../game/draw';
import {
  computeCoverage,
  departmentTargets,
  incidentBonusFor,
  targetTotalFor,
} from '../game/coverage';
import {
  createIncidents,
  failIncident,
  hasExpired,
  incidentToStart,
  isActive,
  registerParticipation,
  startIncident,
} from '../game/incidents';
import type { IncidentRecord } from '../game/incidents';
import { levelFor, levelParams } from '../game/levels';
import { classifyNc, ncPenalty } from '../game/nonconformity';
import { buildReport } from '../game/report';
import { computePoints, evaluateTiming, gradeAnswers } from '../game/scoring';
import type { AnswerItem, AnswerRecord, Player, Session, TaskInstance } from './types';

export interface RoomConfig {
  roomId: string;
  matchSeconds: number;
  incidentStartsSec: number[];
  incidentWindowSec: number;
  incidentPlayersNeeded: number;
  incidentPoints: number;
  maxPlayers: number;
  levels: GameSettings['levels'];
  levelThresholds: GameSettings['levelThresholds'];
  now?: () => number;
  rng?: Rng;
}

export function defaultRoomConfig(overrides: Partial<RoomConfig> = {}): RoomConfig {
  const matchSeconds = overrides.matchSeconds ?? MATCH_SECONDS;
  // Si se acorta la partida (pruebas), los incidentes se reparten en la misma proporción.
  const scale = matchSeconds / MATCH_SECONDS;
  const d = defaultGameSettings();
  return {
    roomId: 'sala-1',
    matchSeconds,
    incidentStartsSec: INCIDENT_STARTS_SEC.map((s) => Math.round(s * scale)),
    incidentWindowSec: Math.max(10, Math.round(d.incidents.windowSec * Math.min(1, scale * 2))),
    incidentPlayersNeeded: INCIDENT_PLAYERS_NEEDED,
    incidentPoints: d.incidents.points,
    maxPlayers: d.maxPlayers,
    levels: d.levels,
    levelThresholds: d.levelThresholds,
    ...overrides,
  };
}

export interface RoomEvents {
  /** Algo cambió en el estado público: conviene difundirlo. */
  dirty: [];
  coverage: [CoverageInfo];
  self: [playerId: string];
  closed: [playerId: string, instanceId: string];
  'incident:start': [IncidentPublic];
  'incident:progress': [IncidentPublic];
  'incident:end': [payload: { id: number; success: boolean }];
  ended: [Report];
  reset: [];
}

type Res<T> = AckResponse<T>;

export function cleanName(raw: string): string {
  return (
    raw
      .normalize('NFC')
      // eslint-disable-next-line no-control-regex -- se eliminan a propósito los caracteres de control
      .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, NAME_MAX_LENGTH)
      .trim()
  );
}

const emptyDeptRecord = (): Record<DepartmentId, number> =>
  Object.fromEntries(DEPARTMENT_IDS.map((d) => [d, 0])) as Record<DepartmentId, number>;

export class Room extends EventEmitter<RoomEvents> {
  readonly cfg: RoomConfig;
  readonly content: Content;
  session: Session;
  report: Report | null = null;
  private instances = new Map<string, TaskInstance>();
  private rng: Rng;
  private clock: () => number;
  private paletteCursor = 0;

  constructor(content: Content, config: RoomConfig) {
    super();
    this.content = content;
    this.cfg = config;
    this.rng = config.rng ?? Math.random;
    this.clock = config.now ?? Date.now;
    this.session = this.newSession();
  }

  now(): number {
    return this.clock();
  }

  private newSession(): Session {
    return {
      id: `${new Date(this.now()).toISOString().replace(/[-:T]/g, '').slice(0, 12)}-${randomBytes(2).toString('hex')}`,
      state: 'LOBBY',
      createdAt: this.now(),
      startedAt: null,
      endsAt: null,
      pausedAt: null,
      endedAt: null,
      endReason: null,
      targetTotal: 0,
      targets: emptyDeptRecord(),
      completed: emptyDeptRecord(),
      bonusTasks: 0,
      taskCounts: {},
      incidents: createIncidents(this.cfg.incidentStartsSec),
      playersAtStart: 0,
      players: new Map(),
    };
  }

  // ---------- Jugadores ----------

  private stageForNewPlayer(): PlayerStage {
    switch (this.session.state) {
      case 'LOBBY':
        return 'lobby';
      case 'TUTORIAL':
      case 'PRACTICE':
      case 'READY':
        return 'tutorial';
      default:
        return 'playing';
    }
  }

  private uniqueName(base: string): string {
    const taken = new Set([...this.session.players.values()].map((p) => p.name.toLowerCase()));
    if (!taken.has(base.toLowerCase())) return base;
    for (let n = 2; n < 1000; n++) {
      const suffix = ` (${n})`;
      const candidate = base.slice(0, NAME_MAX_LENGTH - suffix.length).trim() + suffix;
      if (!taken.has(candidate.toLowerCase())) return candidate;
    }
    return `${base.slice(0, 30)} (${randomBytes(2).toString('hex')})`;
  }

  join(rawName: string): Res<Player> {
    if (this.session.state === 'ENDED') return fail('GAME_ENDED');
    const name = cleanName(rawName);
    if (!name) return fail('NAME_REQUIRED');
    if (this.session.players.size >= this.cfg.maxPlayers) return fail('ROOM_FULL');
    const player: Player = {
      id: randomUUID().slice(0, 8),
      token: randomBytes(24).toString('base64url'),
      name: this.uniqueName(name),
      palette: this.paletteCursor++ % AVATAR_PALETTE_COUNT,
      connected: true,
      stage: this.stageForNewPlayer(),
      department: null,
      tasksCompleted: 0,
      level: 1,
      points: 0,
      seenEvidenceIds: new Set(),
      answers: [],
      incidentsJoined: 0,
      joinedIncidentIds: [],
      practiceDone: false,
      disconnections: 0,
      open: null,
    };
    this.session.players.set(player.id, player);
    this.emit('dirty');
    return ok(player);
  }

  findByToken(token: string): Player | undefined {
    for (const p of this.session.players.values()) if (p.token === token) return p;
    return undefined;
  }

  getPlayer(id: string): Player | undefined {
    return this.session.players.get(id);
  }

  setConnected(playerId: string, connected: boolean): void {
    const p = this.session.players.get(playerId);
    if (!p || p.connected === connected) return;
    p.connected = connected;
    if (!connected && (this.session.state === 'PLAYING' || this.session.state === 'PAUSED')) {
      p.disconnections++;
    }
    this.emit('dirty');
  }

  connectedCount(): number {
    let n = 0;
    for (const p of this.session.players.values()) if (p.connected) n++;
    return n;
  }

  // ---------- Facilitador ----------

  facilitatorAction(action: FacilitatorAction): Res<null> {
    const s = this.session;
    switch (action) {
      case 'tutorial':
        if (s.state !== 'LOBBY') return fail('INVALID_ACTION');
        s.state = 'TUTORIAL';
        for (const p of s.players.values()) p.stage = 'tutorial';
        for (const p of s.players.values()) this.emit('self', p.id);
        break;
      case 'start':
        if (s.state !== 'LOBBY' && s.state !== 'TUTORIAL') return fail('INVALID_ACTION');
        if (this.connectedCount() === 0) {
          return fail('INVALID_ACTION', 'No hay jugadores conectados para iniciar la auditoría.');
        }
        this.startMatch();
        break;
      case 'pause':
        if (s.state !== 'PLAYING') return fail('INVALID_ACTION');
        s.state = 'PAUSED';
        s.pausedAt = this.now();
        break;
      case 'resume':
        if (s.state !== 'PAUSED' || s.pausedAt === null) return fail('INVALID_ACTION');
        this.shiftClocks(this.now() - s.pausedAt);
        s.pausedAt = null;
        s.state = 'PLAYING';
        break;
      case 'end':
        if (s.state !== 'PLAYING' && s.state !== 'PAUSED') return fail('INVALID_ACTION');
        this.endMatch('facilitator');
        return ok(null);
      case 'reset':
        this.resetSession();
        return ok(null);
    }
    this.emit('dirty');
    return ok(null);
  }

  // ---------- Configuración de la partida ----------

  getSettings(): GameSettings {
    const c = this.cfg;
    return {
      matchSeconds: c.matchSeconds,
      maxPlayers: c.maxPlayers,
      levels: {
        1: { ...c.levels[1] },
        2: { ...c.levels[2] },
        3: { ...c.levels[3] },
      },
      levelThresholds: { ...c.levelThresholds },
      incidents: {
        startsSec: [...c.incidentStartsSec],
        windowSec: c.incidentWindowSec,
        points: c.incidentPoints,
      },
    };
  }

  /** Copia los ajustes a la configuración viva (sin tocar la sesión). */
  loadSettings(next: GameSettings): void {
    const c = this.cfg;
    c.matchSeconds = next.matchSeconds;
    c.maxPlayers = next.maxPlayers;
    c.levels = { 1: { ...next.levels[1] }, 2: { ...next.levels[2] }, 3: { ...next.levels[3] } };
    c.levelThresholds = { ...next.levelThresholds };
    c.incidentStartsSec = [...next.incidents.startsSec];
    c.incidentWindowSec = next.incidents.windowSec;
    c.incidentPoints = next.incidents.points;
  }

  private startMatch(): void {
    const s = this.session;
    const now = this.now();
    s.playersAtStart = this.connectedCount();
    // La auditoría cubre todas las tareas, cada una una vez.
    s.targetTotal = targetTotalFor(s.playersAtStart, this.chainLength());
    s.targets = departmentTargets(s.targetTotal);
    s.startedAt = now;
    s.endsAt = now + this.cfg.matchSeconds * 1000;
    s.state = 'PLAYING';
    for (const p of s.players.values()) {
      if (p.open) this.closeInstance(p);
      p.stage = 'playing';
    }
    this.emit('coverage', this.coverage());
    for (const p of s.players.values()) this.emit('self', p.id);
  }

  /** Al reanudar tras una pausa, todos los relojes avanzan lo que duró la pausa. */
  private shiftClocks(pausedMs: number): void {
    const s = this.session;
    if (s.startedAt !== null) s.startedAt += pausedMs;
    if (s.endsAt !== null) s.endsAt += pausedMs;
    for (const inc of s.incidents) if (inc.deadline !== null) inc.deadline += pausedMs;
    for (const inst of this.instances.values()) if (!inst.submitted) inst.startedAt += pausedMs;
  }

  private resetSession(): void {
    const old = this.session;
    this.instances.clear();
    this.report = null;
    const fresh = this.newSession();
    this.session = fresh;
    // Quienes siguen conectados pasan a la sesión nueva; los desconectados se quitan de la lista.
    for (const p of [...old.players.values()].filter((pl) => pl.connected)) {
      fresh.players.set(p.id, {
        ...p,
        stage: 'lobby',
        department: null,
        tasksCompleted: 0,
        level: 1,
        points: 0,
        seenEvidenceIds: new Set(),
        answers: [],
        incidentsJoined: 0,
        joinedIncidentIds: [],
        practiceDone: false,
        disconnections: 0,
        open: null,
      });
    }
    this.emit('reset');
    this.emit('dirty');
    for (const p of fresh.players.values()) this.emit('self', p.id);
  }

  // ---------- Reloj ----------

  /** Hora de referencia de los contadores: durante una pausa el tiempo "se detiene". */
  private clockRef(): number {
    const s = this.session;
    return s.state === 'PAUSED' && s.pausedAt !== null ? s.pausedAt : this.now();
  }

  matchRemainingMs(): number {
    const s = this.session;
    if (s.state === 'ENDED') return 0;
    if (s.endsAt === null) return this.cfg.matchSeconds * 1000;
    return Math.max(0, s.endsAt - this.clockRef());
  }

  private elapsedSec(): number {
    const s = this.session;
    if (s.startedAt === null) return 0;
    return Math.max(0, (this.now() - s.startedAt) / 1000);
  }

  /** Llamar cada segundo: fin de partida, incidentes y tareas abandonadas. */
  tick(): void {
    const s = this.session;
    if (s.state !== 'PLAYING' || s.endsAt === null) return;
    const now = this.now();
    if (now >= s.endsAt) {
      this.endMatch('time');
      return;
    }

    const active = s.incidents.find(isActive);
    if (active && hasExpired(active, now)) {
      failIncident(active);
      this.emit('incident:end', { id: active.id, success: false });
      this.emit('dirty');
    }
    const due = incidentToStart(s.incidents, this.elapsedSec());
    if (due) {
      startIncident(due, now, this.cfg.incidentWindowSec * 1000);
      this.emit('incident:start', this.incidentPublic(due));
      this.emit('dirty');
    }

    for (const p of s.players.values()) {
      const inst = p.open;
      if (
        inst &&
        inst.kind !== 'practice' &&
        now - inst.startedAt > inst.limitMs + INSTANCE_AUTOCLOSE_MS
      ) {
        // Tarea abandonada (cliente caído): se cierra como agotada.
        this.finishTask(p, inst, [], now);
        this.emit('closed', p.id, inst.id);
      }
    }
  }

  // ---------- Cobertura ----------

  coverage(): CoverageInfo {
    const s = this.session;
    return computeCoverage({
      completed: s.completed,
      targets: s.targets,
      bonusTasks: s.bonusTasks,
      targetTotal: s.targetTotal,
    });
  }

  // ---------- Fin de partida ----------

  private endMatch(reason: 'complete' | 'time' | 'facilitator'): void {
    const s = this.session;
    if (s.state === 'ENDED') return;
    const now = this.now();
    for (const inc of s.incidents) {
      if (isActive(inc)) {
        failIncident(inc);
        this.emit('incident:end', { id: inc.id, success: false });
      }
    }
    for (const p of s.players.values()) if (p.open) this.closeInstance(p);
    s.state = 'ENDED';
    s.endedAt = now;
    s.endReason = reason;
    s.pausedAt = null;
    this.report = this.buildReport();
    this.emit('ended', this.report);
    this.emit('dirty');
    for (const p of s.players.values()) this.emit('self', p.id);
  }

  private closeInstance(p: Player): void {
    const inst = p.open;
    if (!inst) return;
    inst.submitted = true;
    p.open = null;
    this.emit('closed', p.id, inst.id);
  }

  buildReport(): Report {
    const s = this.session;
    return buildReport({
      sessionId: s.id,
      endReason: s.endReason ?? 'facilitator',
      players: [...s.players.values()],
      controls: this.content.controls,
      coverage: this.coverage(),
      incidents: s.incidents,
      playersAtStart: s.playersAtStart,
      startedAt: s.startedAt,
      endedAt: s.endedAt ?? this.now(),
    });
  }

  // ---------- Departamentos y tareas ----------

  private requirePlaying(): Res<never> | null {
    switch (this.session.state) {
      case 'PLAYING':
        return null;
      case 'PAUSED':
        return fail('GAME_PAUSED');
      case 'ENDED':
        return fail('GAME_ENDED');
      default:
        return fail('GAME_NOT_PLAYING');
    }
  }

  /** Tareas jugables de un departamento. */
  private chain(department: DepartmentId): TaskDef[] {
    return this.content.tasks.filter(
      (t) => t.department === department && !t.isIncident && !t.isPractice,
    );
  }

  private chainLength(): number {
    return this.content.tasks.filter((t) => !t.isIncident && !t.isPractice).length;
  }

  /** Tareas normales que el jugador ya terminó, con su no conformidad. */
  private doneTasks(p: Player): Map<string, NcLevel> {
    const done = new Map<string, NcLevel>();
    for (const rec of p.answers) if (rec.kind === 'task') done.set(rec.taskId, rec.nc ?? 'none');
    return done;
  }

  cardsFor(playerId: string, department: DepartmentId): TaskCard[] {
    const s = this.session;
    const player = s.players.get(playerId);
    const done = player ? this.doneTasks(player) : new Map<string, NcLevel>();
    const cards: TaskCard[] = this.chain(department).map((t) => {
      const isDone = done.has(t.id);
      return {
        taskId: t.id,
        template: t.template,
        controlIds: t.controlIds,
        title: t.title,
        isIncident: false,
        status: isDone ? 'done' : 'available',
        nc: isDone ? (done.get(t.id) ?? 'none') : null,
      };
    });
    const active = s.incidents.find(isActive);
    if (
      active &&
      player &&
      department === INCIDENT_DEPARTMENT &&
      !active.requested.includes(player.id)
    ) {
      const t = this.content.tasks.find((x) => x.isIncident);
      if (t) {
        cards.unshift({
          taskId: t.id,
          template: t.template,
          controlIds: t.controlIds,
          title: t.title,
          isIncident: true,
          status: 'available',
          nc: null,
        });
      }
    }
    return cards;
  }

  enterDepartment(playerId: string, department: DepartmentId): Res<TaskCard[]> {
    const blocked = this.requirePlaying();
    if (blocked) return blocked;
    const p = this.session.players.get(playerId);
    if (!p) return fail('NOT_JOINED');
    if (p.open && p.department !== department) {
      return fail('INVALID_ACTION', 'Termina la tarea abierta antes de cambiar de departamento.');
    }
    p.department = department;
    this.emit('dirty');
    this.emit('self', p.id);
    return ok(this.cardsFor(playerId, department));
  }

  private publicInstance(inst: TaskInstance): TaskInstancePublic {
    const task = this.content.taskById.get(inst.taskId) as TaskDef;
    const remaining = Math.max(0, inst.limitMs - (this.clockRef() - inst.startedAt));
    return {
      instanceId: inst.id,
      taskId: task.id,
      kind: inst.kind,
      template: task.template,
      department: task.department,
      controlIds: task.controlIds,
      title: task.title,
      npcLine: task.npcLine,
      level: inst.level,
      durationMs: inst.limitMs,
      remainingMs: remaining,
      queryLimit: RECORD_QUERY_LIMIT,
      // Las respuestas, los motivos y el contenido de los registros nunca salen en la instancia.
      evidences: inst.presented,
    };
  }

  openInstance(playerId: string): TaskInstancePublic | null {
    const p = this.session.players.get(playerId);
    return p?.open ? this.publicInstance(p.open) : null;
  }

  private createInstance(
    p: Player,
    task: TaskDef,
    kind: TaskKind,
    level: 1 | 2 | 3,
    count: number,
    seconds: number,
    incidentId: number | null,
  ): TaskInstance {
    const evidences = drawEvidences({
      bank: task.evidences,
      level,
      count,
      seen: p.seenEvidenceIds,
      rng: this.rng,
    });
    for (const e of evidences) p.seenEvidenceIds.add(e.id);
    const inst: TaskInstance = {
      id: randomUUID(),
      playerId: p.id,
      taskId: task.id,
      kind,
      level,
      startedAt: this.now(),
      limitMs: seconds * 1000,
      evidences,
      presented: evidences.map((e) => presentEvidence(e, this.rng)),
      incidentId,
      submitted: false,
      consulted: new Map(),
      correctIds: null,
      assessed: false,
    };
    this.instances.set(inst.id, inst);
    p.open = inst;
    return inst;
  }

  taskRequest(playerId: string, taskId: string): Res<TaskInstancePublic> {
    const blocked = this.requirePlaying();
    if (blocked) return blocked;
    const p = this.session.players.get(playerId);
    if (!p) return fail('NOT_JOINED');
    // Idempotente: si ya hay una tarea abierta, se devuelve esa.
    if (p.open) return ok(this.publicInstance(p.open));

    const task = this.content.taskById.get(taskId);
    if (!task || task.isPractice) return fail('TASK_NOT_FOUND');
    if (p.department !== task.department) {
      return fail('INVALID_ACTION', 'Entra primero al departamento de esa tarea.');
    }

    if (task.isIncident) {
      const active = this.session.incidents.find(isActive);
      if (!active) return fail('INCIDENT_NOT_ACTIVE');
      if (active.requested.includes(p.id)) return fail('INCIDENT_ALREADY_JOINED');
      active.requested.push(p.id);
      const inst = this.createInstance(
        p,
        task,
        'incident',
        INCIDENT_TASK.level,
        INCIDENT_TASK.n,
        INCIDENT_TASK.seconds,
        active.id,
      );
      this.emit('dirty');
      return ok(this.publicInstance(inst));
    }

    // Cada tarea se hace una sola vez; el jugador elige libremente el departamento y la tarea.
    if (this.doneTasks(p).has(task.id)) {
      return fail('TASK_DONE', 'Ya completaste esta tarea: no se puede repetir.');
    }

    const level = levelFor(p.tasksCompleted, this.cfg.levelThresholds);
    const params = levelParams(level, this.cfg.levels);
    const inst = this.createInstance(p, task, 'task', level, params.n, params.seconds, null);
    return ok(this.publicInstance(inst));
  }

  taskSubmit(playerId: string, payload: TaskSubmitPayload): Res<TaskResult> {
    const blocked = this.requirePlaying();
    if (blocked) return blocked;
    const p = this.session.players.get(playerId);
    if (!p) return fail('NOT_JOINED');
    const inst = this.instances.get(payload.instanceId);
    if (!inst) return fail('INSTANCE_NOT_FOUND');
    if (inst.playerId !== p.id) return fail('INSTANCE_NOT_YOURS');
    if (inst.submitted) return fail('ALREADY_SUBMITTED');
    if (inst.kind === 'practice') return fail('INSTANCE_NOT_FOUND');
    return ok(this.finishTask(p, inst, payload.answers, this.now()));
  }

  /** El jugador solicita un registro: solo se pueden abrir RECORD_QUERY_LIMIT por caso. */
  inspectRecord(playerId: string, payload: InspectPayload): Res<RecordOpened> {
    const p = this.session.players.get(playerId);
    if (!p) return fail('NOT_JOINED');
    const inst = this.instances.get(payload.instanceId);
    if (!inst) return fail('INSTANCE_NOT_FOUND');
    if (inst.playerId !== p.id) return fail('INSTANCE_NOT_YOURS');
    if (inst.submitted) return fail('ALREADY_SUBMITTED');
    if (inst.kind !== 'practice') {
      const blocked = this.requirePlaying();
      if (blocked) return blocked;
    }
    const ev = inst.evidences.find((e) => e.id === payload.evidenceId);
    const record = ev?.records.find((r) => r.id === payload.recordId);
    if (!ev || !record) return fail('INVALID_ACTION', 'Ese registro no existe en este caso.');
    let opened = inst.consulted.get(ev.id);
    if (!opened) {
      opened = new Set();
      inst.consulted.set(ev.id, opened);
    }
    if (!opened.has(record.id)) {
      if (opened.size >= RECORD_QUERY_LIMIT) {
        return fail(
          'INVALID_ACTION',
          `Ya usaste tus ${RECORD_QUERY_LIMIT} consultas en este caso.`,
        );
      }
      opened.add(record.id);
    }
    return ok({
      id: record.id,
      name: record.name,
      detail: record.detail,
      queriesLeft: RECORD_QUERY_LIMIT - opened.size,
    });
  }

  /**
   * Autoevaluación de una tarea ya entregada: el jugador marca los criterios que cumplió su hallazgo.
   * Solo cuentan los casos que decidió bien; los puntos de razonamiento se suman al total.
   */
  taskAssess(playerId: string, payload: AssessPayload): Res<AssessResult> {
    const p = this.session.players.get(playerId);
    if (!p) return fail('NOT_JOINED');
    if (this.session.state === 'ENDED') return fail('GAME_ENDED');
    const inst = this.instances.get(payload.instanceId);
    if (!inst) return fail('INSTANCE_NOT_FOUND');
    if (inst.playerId !== p.id) return fail('INSTANCE_NOT_YOURS');
    if (!inst.submitted || inst.kind !== 'task' || !inst.correctIds) {
      return fail('INVALID_ACTION', 'Esta tarea no tiene autoevaluación.');
    }
    if (inst.assessed)
      return fail('INVALID_ACTION', 'Ya enviaste tu autoevaluación de esta tarea.');
    const record = p.answers.find((r) => r.kind === 'task' && r.taskId === inst.taskId);
    if (!record) return fail('INSTANCE_NOT_FOUND');

    let metTotal = 0;
    let criteriaAll = 0;
    for (const item of record.items) {
      const ev = inst.evidences.find((e) => e.id === item.evidenceId)!;
      criteriaAll += ev.criteria.length;
      if (!inst.correctIds.has(ev.id)) continue;
      const ticked = payload.met.find((m) => m.evidenceId === ev.id)?.criteria ?? [];
      const valid = new Set(ev.criteria.map((c) => c.id));
      const met = new Set(ticked.filter((id) => valid.has(id))).size;
      item.criteriaMet = met;
      metTotal += met;
    }
    const points =
      criteriaAll > 0 ? Math.round((REASONING_POINTS * inst.level * metTotal) / criteriaAll) : 0;
    inst.assessed = true;
    record.reasoningPoints = points;
    record.pointsAwarded += points;
    p.points += points;
    this.emit('self', p.id);
    this.emit('dirty');
    return ok({
      reasoningPoints: points,
      met: metTotal,
      total: criteriaAll,
      totalPoints: p.points,
    });
  }

  // ---------- Práctica ----------

  practiceRequest(playerId: string): Res<TaskInstancePublic> {
    const p = this.session.players.get(playerId);
    if (!p) return fail('NOT_JOINED');
    if (this.session.state !== 'TUTORIAL') return fail('NOT_IN_TUTORIAL');
    if (p.open && p.open.kind === 'practice') return ok(this.publicInstance(p.open));
    if (p.practiceDone) return fail('INVALID_ACTION', 'Ya hiciste la práctica.');
    const task = this.content.tasks.find((t) => t.isPractice);
    if (!task) return fail('TASK_NOT_FOUND');
    const inst = this.createInstance(
      p,
      task,
      'practice',
      PRACTICE.level,
      PRACTICE.n,
      PRACTICE.seconds,
      null,
    );
    p.stage = 'practice';
    this.emit('dirty');
    this.emit('self', p.id);
    return ok(this.publicInstance(inst));
  }

  practiceSubmit(playerId: string, payload: TaskSubmitPayload): Res<TaskResult> {
    const p = this.session.players.get(playerId);
    if (!p) return fail('NOT_JOINED');
    const inst = this.instances.get(payload.instanceId);
    if (!inst || inst.kind !== 'practice') return fail('INSTANCE_NOT_FOUND');
    if (inst.playerId !== p.id) return fail('INSTANCE_NOT_YOURS');
    if (inst.submitted) return fail('ALREADY_SUBMITTED');
    if (this.session.state !== 'TUTORIAL') return fail('NOT_IN_TUTORIAL');
    const result = this.finishTask(p, inst, payload.answers, this.now());
    p.practiceDone = true;
    p.stage = 'ready';
    this.emit('dirty');
    this.emit('self', p.id);
    return ok(result);
  }

  // ---------- Calificación (común a tarea, incidente y práctica) ----------

  private finishTask(
    p: Player,
    inst: TaskInstance,
    submitted: TaskSubmitPayload['answers'],
    submittedAt: number,
  ): TaskResult {
    const s = this.session;
    const task = this.content.taskById.get(inst.taskId) as TaskDef;
    const timing = evaluateTiming({
      startedAt: inst.startedAt,
      submittedAt,
      limitMs: inst.limitMs,
    });
    const graded = gradeAnswers(inst.evidences, submitted, timing.late);
    const correct = graded.filter((g) => g.correct).length;
    const rawPts = computePoints({
      level: inst.level,
      correct,
      total: graded.length,
      timeUsedMs: timing.timeUsedMs,
      limitMs: inst.limitMs,
      kind: inst.kind,
    });

    // No conformidad: solo las tareas normales la registran; resta puntos sin bajar de cero.
    const nc: NcLevel | undefined =
      inst.kind === 'task'
        ? classifyNc(
            graded.map((g, i) => ({
              correct: g.correct,
              given: g.given,
              answer: inst.evidences[i]!.answer,
            })),
          )
        : undefined;
    const awarded = Math.max(0, rawPts.points - (nc ? ncPenalty(nc) : 0));
    const pts = { ...rawPts, points: awarded };
    const ncLost = rawPts.points - awarded;

    inst.submitted = true;
    p.open = null;

    inst.correctIds = new Set(
      inst.evidences.filter((_, i) => graded[i]!.correct).map((ev) => ev.id),
    );
    const items: ResultItem[] = inst.evidences.map((ev: Evidence, i) => ({
      evidenceId: ev.id,
      text: ev.text,
      given: graded[i]!.given as ResultItem['given'],
      answer: ev.answer,
      note: graded[i]!.note,
      correct: graded[i]!.correct,
      why: ev.why,
      model: ev.model,
      criteria: ev.criteria,
      records: ev.records.map((r) => ({
        id: r.id,
        name: r.name,
        detail: r.detail,
        key: r.key === true,
        consulted: inst.consulted.get(ev.id)?.has(r.id) ?? false,
      })),
    }));

    const levelBefore = p.level;
    let incidentInfo: TaskResult['incident'];

    if (inst.kind !== 'practice') {
      const record: AnswerRecord = {
        taskId: task.id,
        controlIds: task.controlIds,
        department: task.department,
        template: task.template,
        level: inst.level,
        kind: inst.kind,
        startedAt: inst.startedAt,
        submittedAt,
        timeUsedMs: timing.timeUsedMs,
        timedOut: timing.timedOut,
        items: inst.evidences.map((ev, i): AnswerItem => ({
          evidenceId: ev.id,
          controlId: task.controlIds[0]!,
          text: ev.text,
          given: graded[i]!.given,
          answer: ev.answer,
          note: graded[i]!.note,
          correct: graded[i]!.correct,
          criteriaTotal: ev.criteria.length,
        })),
        pointsAwarded: pts.points,
        ...(nc ? { nc, ncPenalty: ncLost } : {}),
      };
      p.answers.push(record);
      p.points += pts.points;

      if (inst.kind === 'incident') {
        incidentInfo = this.registerIncident(p, inst, submittedAt);
      } else {
        p.tasksCompleted++;
        p.level = levelFor(p.tasksCompleted, this.cfg.levelThresholds);
        s.completed[task.department]++;
        s.taskCounts[task.id] = (s.taskCounts[task.id] ?? 0) + 1;
        this.emit('coverage', this.coverage());
      }
    }

    const result: TaskResult = {
      instanceId: inst.id,
      taskId: task.id,
      kind: inst.kind,
      template: task.template,
      department: task.department,
      controlIds: task.controlIds,
      level: inst.level,
      items,
      correctCount: correct,
      total: graded.length,
      accuracy: pts.accuracy,
      timeUsedMs: timing.timeUsedMs,
      timedOut: timing.timedOut,
      points: pts.points,
      speedBonus: pts.speedBonus,
      levelBefore,
      levelAfter: p.level,
      totalPoints: p.points,
      tasksCompleted: p.tasksCompleted,
      reasoningMax: inst.kind === 'task' ? REASONING_POINTS * inst.level : 0,
      ...(nc ? { nc, ncPenalty: ncLost } : {}),
      ...(incidentInfo ? { incident: incidentInfo } : {}),
    };

    this.emit('self', p.id);
    this.emit('dirty');

    // Cobertura al 100 %: la auditoría termina después de entregar este resultado.
    if (inst.kind === 'task' && this.coverage().total >= 1) this.endMatch('complete');
    return result;
  }

  private registerIncident(p: Player, inst: TaskInstance, now: number): TaskResult['incident'] {
    const s = this.session;
    const incident = s.incidents.find((i) => i.id === inst.incidentId);
    const needed = this.cfg.incidentPlayersNeeded;
    if (!incident) return { joined: false, participants: 0, needed };
    const { outcome, resolved } = registerParticipation(incident, p.id, now, needed);
    const joined = outcome === 'joined';
    if (joined) {
      p.incidentsJoined++;
      p.joinedIncidentIds.push(incident.id);
      if (resolved) this.resolveIncident(incident);
      else this.emit('incident:progress', this.incidentPublic(incident));
    }
    return { joined, participants: incident.participants.length, needed };
  }

  private resolveIncident(incident: IncidentRecord): void {
    const s = this.session;
    s.bonusTasks += incidentBonusFor(s.targetTotal);
    for (const id of incident.participants) {
      const pl = s.players.get(id);
      if (pl) {
        pl.points += this.cfg.incidentPoints;
        this.emit('self', id);
      }
    }
    this.emit('incident:end', { id: incident.id, success: true });
    this.emit('coverage', this.coverage());
    // Un bono de cobertura puede completar la auditoría.
    if (this.coverage().total >= 1) this.endMatch('complete');
  }

  private incidentPublic(incident: IncidentRecord): IncidentPublic {
    return {
      id: incident.id,
      remainingMs:
        incident.deadline !== null ? Math.max(0, incident.deadline - this.clockRef()) : 0,
      participants: incident.participants.length,
      needed: this.cfg.incidentPlayersNeeded,
      participantIds: [...incident.participants],
    };
  }

  // ---------- Vistas públicas ----------

  publicState(): PublicState {
    const s = this.session;
    const active = s.incidents.find(isActive);
    return {
      roomId: this.cfg.roomId,
      sessionId: s.id,
      state: s.state,
      matchMs: this.cfg.matchSeconds * 1000,
      remainingMs: this.matchRemainingMs(),
      targetTotal: s.targetTotal,
      targets: s.targets,
      completed: s.completed,
      bonusTasks: s.bonusTasks,
      coverage: this.coverage(),
      players: [...s.players.values()].map((p) => ({
        id: p.id,
        name: p.name,
        department: p.department,
        connected: p.connected,
        palette: p.palette,
        stage: p.stage,
      })),
      taskCounts: s.taskCounts,
      incident: active ? this.incidentPublic(active) : null,
      incidentsResolved: s.incidents.filter((i) => i.success === true).length,
      endReason: s.endReason,
      report: this.report,
    };
  }

  selfState(playerId: string): SelfState | null {
    const p = this.session.players.get(playerId);
    if (!p) return null;
    let correct = 0;
    let total = 0;
    for (const rec of p.answers) {
      for (const it of rec.items) {
        total++;
        if (it.correct) correct++;
      }
    }
    return {
      id: p.id,
      name: p.name,
      palette: p.palette,
      stage: p.stage,
      department: p.department,
      points: p.points,
      tasksCompleted: p.tasksCompleted,
      level: p.level,
      accuracy: total > 0 ? correct / total : null,
      incidentsJoined: p.incidentsJoined,
      joinedIncidentIds: p.joinedIncidentIds,
      ncMajor: p.answers.filter((r) => r.nc === 'major').length,
      ncMinor: p.answers.filter((r) => r.nc === 'minor').length,
    };
  }

  /** Fila de esta auditoría para el panel del docente. */
  facilitatorRow(): FacilitatorPlayer | null {
    const p = [...this.session.players.values()][0];
    if (!p) return null;
    const self = this.selfState(p.id)!;
    return {
      id: p.id,
      name: p.name,
      connected: p.connected,
      audit: this.session.state,
      stage: p.stage,
      department: p.department,
      tasks: p.tasksCompleted,
      points: p.points,
      accuracy: self.accuracy,
      ncMajor: self.ncMajor,
      ncMinor: self.ncMinor,
      remainingMs: this.matchRemainingMs(),
      coverage: this.coverage().total,
    };
  }
}
