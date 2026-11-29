import { EventEmitter } from 'node:events';
import { defaultGameSettings } from '@auditas/shared';
import type {
  FacilitatorState,
  GameSettings,
  LobbyPlayer,
  MatchInfo,
  MatchPhase,
  Report,
} from '@auditas/shared';
import type { Content } from '../content/loader';
import { fail, ok } from '../errors';
import type { AckResponse } from '@auditas/shared';
import { Room, cleanName, defaultRoomConfig } from './Room';
import type { RoomConfig } from './Room';
import type { Player } from './types';

type Res<T> = AckResponse<T>;

export interface HubEvents {
  /** Se creó una auditoría (nueva o restaurada). */
  created: [Room];
  /** Cambió algo que el panel del docente muestra. */
  dirty: [];
  /** Se borraron todas las auditorías. */
  cleared: [];
}

export interface HubOptions {
  /** Reloj y generador inyectables (pruebas). */
  config?: Partial<RoomConfig>;
}

/**
 * Partida común con avance individual: cada persona tiene su propia sala (tareas, puntos y no
 * conformidades propias), pero todas esperan en una sala de espera y empiezan, se pausan y terminan a la
 * vez cuando el docente lo decide, con el mismo reloj. Quien entra con la partida en marcha juega el
 * tiempo que queda.
 */
export class Hub extends EventEmitter<HubEvents> {
  readonly content: Content;
  private settings: GameSettings;
  private readonly overrides: Partial<RoomConfig>;
  private readonly byId = new Map<string, Room>();
  private counter = 0;
  private readonly clock: () => number;
  phase: MatchPhase = 'LOBBY';
  private startedAt: number | null = null;
  private endsAt: number | null = null;
  private pausedAt: number | null = null;

  constructor(content: Content, opts: HubOptions & { settings?: GameSettings } = {}) {
    super();
    this.content = content;
    this.overrides = opts.config ?? {};
    this.settings = opts.settings ?? defaultGameSettings();
    this.clock = this.overrides.now ?? Date.now;
  }

  // ---------- Configuración ----------

  getSettings(): GameSettings {
    return structuredClone(this.settings);
  }

  /** En la sala de espera se aplica a todos los presentes; una partida en curso no cambia. */
  updateSettings(next: GameSettings): Res<null> {
    this.settings = structuredClone(next);
    if (this.phase === 'LOBBY') for (const r of this.byId.values()) r.reconfigure(next);
    this.emit('dirty');
    return ok(null);
  }

  private newRoomConfig(): RoomConfig {
    const s = this.settings;
    this.counter++;
    const cfg = defaultRoomConfig({ roomId: `auditoria-${this.counter}`, ...this.overrides });
    // Cada sala es individual; el límite de auditorías simultáneas lo controla el concentrador.
    cfg.maxPlayers = 1;
    cfg.matchSeconds = s.matchSeconds;
    cfg.levels = structuredClone(s.levels);
    cfg.levelThresholds = { ...s.levelThresholds };
    cfg.incidentStartsSec = [...s.incidents.startsSec];
    cfg.incidentWindowSec = s.incidents.windowSec;
    cfg.incidentPoints = s.incidents.points;
    return cfg;
  }

  // ---------- Auditorías ----------

  rooms(): Room[] {
    return [...this.byId.values()];
  }

  get size(): number {
    return this.byId.size;
  }

  /** Registra una sala ya creada (restauración desde un respaldo). */
  adopt(room: Room): void {
    const player = [...room.session.players.values()][0];
    if (!player) return;
    this.byId.set(player.id, room);
    this.listen(room);
    // La fase común se deduce de las salas restauradas (una partida en curso vuelve en pausa).
    const st = room.session.state;
    if (st === 'PAUSED' || st === 'PLAYING') {
      this.phase = 'PAUSED';
      this.startedAt = this.startedAt ?? room.session.startedAt;
      this.endsAt = Math.max(this.endsAt ?? 0, room.session.endsAt ?? 0);
      this.pausedAt = this.pausedAt ?? this.now();
    } else if (st === 'ENDED' && this.phase === 'LOBBY') {
      this.phase = 'ENDED';
    }
    this.emit('created', room);
  }

  private now(): number {
    return this.clock();
  }

  /** Sala vacía con las reglas vigentes (para restaurar un respaldo). */
  createEmptyRoom(): Room {
    return new Room(this.content, this.newRoomConfig());
  }

  private takenNames(): Set<string> {
    return new Set(
      this.rooms().flatMap((r) => [...r.session.players.values()].map((p) => p.name.toLowerCase())),
    );
  }

  /** Nombre único entre todas las auditorías: el docente necesita distinguir a cada estudiante. */
  private uniqueName(base: string): string {
    const taken = this.takenNames();
    if (!taken.has(base.toLowerCase())) return base;
    for (let n = 2; n < 1000; n++) {
      const candidate = `${base.slice(0, 36).trim()} (${n})`;
      if (!taken.has(candidate.toLowerCase())) return candidate;
    }
    return `${base.slice(0, 30)} (${Math.random().toString(16).slice(2, 6)})`;
  }

  /** Crea la auditoría de una persona y la deja en el tutorial. */
  join(rawName: string): Res<{ room: Room; player: Player }> {
    const name = cleanName(rawName);
    if (!name) return fail('NAME_REQUIRED');
    if (this.phase === 'ENDED') return fail('GAME_ENDED');
    if (this.byId.size >= this.settings.maxPlayers) return fail('ROOM_FULL');
    const room = new Room(this.content, this.newRoomConfig());
    const res = room.join(this.uniqueName(name));
    if (!res.ok) return res;
    room.facilitatorAction('tutorial');
    this.byId.set(res.data.id, room);
    this.listen(room);
    this.emit('created', room);
    this.emit('dirty');
    return ok({ room, player: res.data });
  }

  private listen(room: Room): void {
    // Quien termina su práctica con la partida ya en marcha entra a jugar con el tiempo que queda.
    room.on('ready', () => this.lateStart(room));
  }

  private lateStart(room: Room): void {
    if (this.phase !== 'PLAYING' || this.endsAt === null || this.startedAt === null) return;
    if (room.session.state !== 'TUTORIAL') return;
    const now = this.now();
    room.retimeForLateStart((this.endsAt - now) / 1000, (now - this.startedAt) / 1000);
    room.facilitatorAction('start');
  }

  // ---------- Partida común ----------

  /** El docente inicia la partida: todas las salas empiezan a la vez con el mismo reloj. */
  startAll(): Res<null> {
    if (this.phase !== 'LOBBY') return fail('INVALID_ACTION', 'La partida ya empezó.');
    const waiting = this.rooms().filter((r) => r.session.state === 'TUTORIAL');
    if (!waiting.some((r) => r.connectedCount() > 0)) {
      return fail('INVALID_ACTION', 'No hay jugadores conectados para iniciar la partida.');
    }
    const now = this.now();
    this.startedAt = now;
    this.endsAt = now + this.settings.matchSeconds * 1000;
    this.phase = 'PLAYING';
    for (const r of waiting) r.facilitatorAction('start');
    this.emit('dirty');
    return ok(null);
  }

  pauseAll(): Res<null> {
    if (this.phase !== 'PLAYING') return fail('INVALID_ACTION');
    this.phase = 'PAUSED';
    this.pausedAt = this.now();
    for (const r of this.byId.values()) r.facilitatorAction('pause');
    this.emit('dirty');
    return ok(null);
  }

  resumeAll(): Res<null> {
    if (this.phase !== 'PAUSED') return fail('INVALID_ACTION');
    if (this.pausedAt !== null) {
      const paused = this.now() - this.pausedAt;
      if (this.startedAt !== null) this.startedAt += paused;
      if (this.endsAt !== null) this.endsAt += paused;
    }
    this.pausedAt = null;
    this.phase = 'PLAYING';
    for (const r of this.byId.values()) r.facilitatorAction('resume');
    // Quienes terminaron su práctica durante la pausa entran ahora.
    for (const r of this.byId.values()) {
      const p = [...r.session.players.values()][0];
      if (p?.practiceDone) this.lateStart(r);
    }
    this.emit('dirty');
    return ok(null);
  }

  /** Milisegundos que quedan de la partida común. */
  remainingMs(): number {
    const matchMs = this.settings.matchSeconds * 1000;
    if (this.phase === 'LOBBY') return matchMs;
    if (this.phase === 'ENDED' || this.endsAt === null) return 0;
    const ref = this.phase === 'PAUSED' && this.pausedAt !== null ? this.pausedAt : this.now();
    return Math.max(0, this.endsAt - ref);
  }

  /** Sala de espera y marcador que ven los jugadores. */
  matchInfo(): MatchInfo {
    const players: LobbyPlayer[] = [];
    for (const r of this.byId.values()) {
      const p = [...r.session.players.values()][0];
      if (!p) continue;
      players.push({
        id: p.id,
        name: p.name,
        palette: p.palette,
        connected: p.connected,
        ready: p.practiceDone,
        tasks: p.tasksCompleted,
        points: p.points,
        finished: r.session.state === 'ENDED',
      });
    }
    players.sort((a, b) =>
      this.phase === 'LOBBY'
        ? a.name.localeCompare(b.name, 'es')
        : b.points - a.points || a.name.localeCompare(b.name, 'es'),
    );
    return {
      phase: this.phase,
      matchMs: this.settings.matchSeconds * 1000,
      remainingMs: this.remainingMs(),
      players,
    };
  }

  findByToken(token: string): { room: Room; player: Player } | undefined {
    for (const room of this.byId.values()) {
      const player = room.findByToken(token);
      if (player) return { room, player };
    }
    return undefined;
  }

  roomOf(playerId: string): Room | undefined {
    return this.byId.get(playerId);
  }

  /** Llamar cada segundo: fin por tiempo, incidentes y tareas abandonadas de cada auditoría. */
  tick(): void {
    for (const room of this.byId.values()) room.tick();
    if (this.phase === 'PLAYING') {
      const rooms = this.rooms();
      const timeUp = this.endsAt !== null && this.now() >= this.endsAt;
      const allDone = rooms.length > 0 && rooms.every((r) => r.session.state === 'ENDED');
      if (timeUp || allDone) {
        this.phase = 'ENDED';
        this.emit('dirty');
      }
    }
  }

  /** Termina todas las auditorías en curso. */
  endAll(): number {
    let n = 0;
    for (const room of this.byId.values()) {
      if (room.facilitatorAction('end').ok) n++;
    }
    if (this.phase !== 'LOBBY') this.phase = 'ENDED';
    this.emit('dirty');
    return n;
  }

  /** Borra todas las auditorías y sus resultados. */
  clear(): void {
    this.byId.clear();
    this.phase = 'LOBBY';
    this.startedAt = null;
    this.endsAt = null;
    this.pausedAt = null;
    this.emit('cleared');
    this.emit('dirty');
  }

  /** Informe de una auditoría: el definitivo si terminó, o el parcial hasta ahora. */
  reportOf(room: Room): Report {
    return room.report ?? room.buildReport();
  }

  facilitatorState(): FacilitatorState {
    const players = this.rooms()
      .map((r) => r.facilitatorRow())
      .filter((r): r is NonNullable<typeof r> => r !== null)
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
    return {
      phase: this.phase,
      matchMs: this.settings.matchSeconds * 1000,
      remainingMs: this.remainingMs(),
      settings: this.getSettings(),
      players,
      stats: {
        total: players.length,
        connected: players.filter((p) => p.connected).length,
        playing: players.filter((p) => p.audit === 'PLAYING' || p.audit === 'PAUSED').length,
        finished: players.filter((p) => p.audit === 'ENDED').length,
        tasksCompleted: players.reduce((n, p) => n + p.tasks, 0),
      },
    };
  }
}
