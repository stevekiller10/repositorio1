import { EventEmitter } from 'node:events';
import { defaultGameSettings } from '@auditas/shared';
import type { FacilitatorState, GameSettings, Report } from '@auditas/shared';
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
 * Cada persona juega su propia auditoría: el concentrador crea una sala individual por jugador y
 * ofrece al docente la vista de todas. Las reglas (duración, niveles…) se aplican a las auditorías nuevas.
 */
export class Hub extends EventEmitter<HubEvents> {
  readonly content: Content;
  private settings: GameSettings;
  private readonly overrides: Partial<RoomConfig>;
  private readonly byId = new Map<string, Room>();
  private counter = 0;

  constructor(content: Content, opts: HubOptions & { settings?: GameSettings } = {}) {
    super();
    this.content = content;
    this.overrides = opts.config ?? {};
    this.settings = opts.settings ?? defaultGameSettings();
  }

  // ---------- Configuración ----------

  getSettings(): GameSettings {
    return structuredClone(this.settings);
  }

  /** Se aplica a las auditorías que se creen a partir de ahora (las en curso no cambian). */
  updateSettings(next: GameSettings): Res<null> {
    this.settings = structuredClone(next);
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
    this.emit('created', room);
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
    if (this.byId.size >= this.settings.maxPlayers) return fail('ROOM_FULL');
    const room = new Room(this.content, this.newRoomConfig());
    const res = room.join(this.uniqueName(name));
    if (!res.ok) return res;
    room.facilitatorAction('tutorial');
    this.byId.set(res.data.id, room);
    this.emit('created', room);
    this.emit('dirty');
    return ok({ room, player: res.data });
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
  }

  /** Termina todas las auditorías en curso. */
  endAll(): number {
    let n = 0;
    for (const room of this.byId.values()) {
      if (room.facilitatorAction('end').ok) n++;
    }
    this.emit('dirty');
    return n;
  }

  /** Borra todas las auditorías y sus resultados. */
  clear(): void {
    this.byId.clear();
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
