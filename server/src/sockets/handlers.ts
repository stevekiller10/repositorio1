import { createHash, timingSafeEqual } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import type { z } from 'zod';
import {
  BACKUP_INTERVAL_MS,
  RATE_LIMIT_PER_SEC,
  STATE_BROADCAST_MS,
  deptEnterSchema,
  emptyPayloadSchema,
  facilitatorActionSchema,
  facilitatorAuthSchema,
  gameSettingsSchema,
  inspectSchema,
  joinPayloadSchema,
  rejoinPayloadSchema,
  taskRequestSchema,
  taskSubmitSchema,
} from '@auditas/shared';
import type {
  AckResponse,
  Catalog,
  ClientToServerEvents,
  ServerToClientEvents,
  Welcome,
} from '@auditas/shared';
import { fail, ok } from '../errors';
import { clearBackups, writeBackup } from '../export/session';
import type { Hub } from '../room/Hub';
import type { Room } from '../room/Room';
import type { Player } from '../room/types';
import { clientIp } from '../security';
import type { AuthGuard } from '../security';

type IO = Server<ClientToServerEvents, ServerToClientEvents>;
type Sock = Socket<ClientToServerEvents, ServerToClientEvents>;
type Reply = (res: AckResponse<unknown>) => void;

interface SocketData {
  playerId?: string;
  facilitator?: boolean;
  badPins: number;
}

const ROOM_FACILITATORS = 'facilitators';
const ROOM_VIEWERS = 'viewers';

export function pinMatches(given: string, expected: string): boolean {
  const a = createHash('sha256').update(given).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

export interface SocketLayerOptions {
  io: IO;
  hub: Hub;
  catalog: Catalog;
  pin: string;
  dataDir: string;
  log: (msg: string) => void;
  guard?: AuthGuard;
  trustProxy?: boolean;
}

export interface SocketLayer {
  stop(): void;
  flush(): void;
}

export function attachSockets(opts: SocketLayerOptions): SocketLayer {
  const { io, hub, catalog, pin, dataDir, log, guard, trustProxy = false } = opts;
  /** playerId -> id de socket vigente */
  const bound = new Map<string, string>();

  const sockets = () => io.sockets.sockets as Map<string, Sock>;
  const socketOf = (playerId: string): Sock | undefined => {
    const id = bound.get(playerId);
    return id ? sockets().get(id) : undefined;
  };
  /** Cada auditoría es de una sola persona. */
  const ownerOf = (room: Room): string | undefined => [...room.session.players.keys()][0];
  const toOwner = (room: Room): Sock | undefined => {
    const id = ownerOf(room);
    return id ? socketOf(id) : undefined;
  };

  // ---------- Difusión ----------
  const dirtyRooms = new Set<Room>();
  let flushTimer: NodeJS.Timeout | null = null;
  let panelDirty = false;
  let matchDirty = false;
  let matchTick = 0;
  /** Sala de espera y marcador: a todos los jugadores conectados. */
  const sendMatch = () => {
    matchDirty = false;
    const info = hub.matchInfo();
    for (const id of bound.values()) sockets().get(id)?.emit('match:update', info);
  };
  const flushPanel = () => {
    panelDirty = false;
    if (
      io.sockets.adapter.rooms.get(ROOM_FACILITATORS)?.size ||
      io.sockets.adapter.rooms.get(ROOM_VIEWERS)?.size
    ) {
      const state = hub.facilitatorState();
      io.to(ROOM_FACILITATORS).to(ROOM_VIEWERS).emit('facilitator:state', state);
    }
  };
  const flush = () => {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    for (const room of dirtyRooms) toOwner(room)?.emit('state:update', room.publicState());
    dirtyRooms.clear();
    if (panelDirty) flushPanel();
    if (matchDirty) sendMatch();
  };
  const scheduleFlush = () => {
    if (!flushTimer) flushTimer = setTimeout(flush, 120);
  };

  const persist = (room: Room) => {
    try {
      writeBackup(dataDir, room);
    } catch (err) {
      log(`No se pudo guardar el respaldo: ${String(err)}`);
    }
  };

  const attachRoom = (room: Room) => {
    room.on('dirty', () => {
      dirtyRooms.add(room);
      panelDirty = true;
      // Fuera de la partida en marcha (sala de espera, pausa, fin) el marcador se envía al instante.
      if (hub.phase !== 'PLAYING') matchDirty = true;
      scheduleFlush();
    });
    room.on('coverage', (cov) =>
      toOwner(room)?.emit('coverage:update', { ...cov, at: Date.now() }),
    );
    room.on('self', (playerId) => {
      const self = room.selfState(playerId);
      if (self) socketOf(playerId)?.emit('player:self', self);
    });
    room.on('closed', (playerId, instanceId) =>
      socketOf(playerId)?.emit('task:closed', { instanceId }),
    );
    room.on('incident:start', (p) => toOwner(room)?.emit('incident:start', p));
    room.on('incident:progress', (p) => toOwner(room)?.emit('incident:progress', p));
    room.on('incident:end', (p) => toOwner(room)?.emit('incident:end', p));
    room.on('ended', (report) => {
      toOwner(room)?.emit('game:end', report);
      dirtyRooms.add(room);
      panelDirty = true;
      flush();
      persist(room);
    });
  };
  for (const room of hub.rooms()) attachRoom(room);
  hub.on('created', attachRoom);
  hub.on('dirty', () => {
    panelDirty = true;
    matchDirty = true;
    scheduleFlush();
  });
  hub.on('cleared', () => {
    try {
      clearBackups(dataDir);
    } catch (err) {
      log(`No se pudieron borrar los respaldos: ${String(err)}`);
    }
    // Quienes estaban jugando pierden su auditoría: vuelven a la pantalla de entrada.
    for (const id of bound.values()) sockets().get(id)?.emit('audit:cleared');
    bound.clear();
    dirtyRooms.clear();
  });

  const clock = setInterval(() => {
    hub.tick();
    // Los relojes de quienes juegan avanzan cada segundo; las auditorías terminadas ya no cambian.
    for (const room of hub.rooms()) {
      if (room.session.state !== 'ENDED') dirtyRooms.add(room);
    }
    panelDirty = true;
    // Durante el juego el marcador se refresca cada 3 s para no saturar la red.
    if (++matchTick % 3 === 0) matchDirty = true;
    flush();
  }, STATE_BROADCAST_MS);
  const backups = setInterval(() => {
    for (const room of hub.rooms()) {
      const st = room.session.state;
      if (st === 'TUTORIAL' || st === 'PLAYING' || st === 'PAUSED') persist(room);
    }
  }, BACKUP_INTERVAL_MS);

  // ---------- Conexiones ----------
  const welcomeFor = (room: Room, player: Player): Welcome => ({
    token: player.token,
    playerId: player.id,
    self: room.selfState(player.id)!,
    catalog,
    instance: room.openInstance(player.id),
  });

  io.on('connection', (socket: Sock) => {
    const data = socket.data as SocketData;
    data.badPins = 0;

    // Límite de ritmo: máximo RATE_LIMIT_PER_SEC mensajes por segundo y por conexión.
    let windowStart = Date.now();
    let count = 0;
    socket.use((packet, next) => {
      const now = Date.now();
      if (now - windowStart >= 1000) {
        windowStart = now;
        count = 0;
      }
      if (++count <= RATE_LIMIT_PER_SEC) return next();
      const last = packet[packet.length - 1];
      if (typeof last === 'function') (last as Reply)(fail('RATE_LIMIT'));
    });

    const bind = <S extends z.ZodType>(
      event: keyof ClientToServerEvents,
      schema: S,
      fn: (payload: z.infer<S>, reply: Reply) => void,
    ) => {
      (socket as unknown as Socket).on(event, (raw: unknown, ack?: unknown) => {
        const reply: Reply = typeof ack === 'function' ? (ack as Reply) : () => undefined;
        const parsed = schema.safeParse(raw ?? {});
        if (!parsed.success) return reply(fail('INVALID_PAYLOAD'));
        try {
          fn(parsed.data, reply);
        } catch (err) {
          log(
            `Error en ${event}: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`,
          );
          reply(fail('INVALID_ACTION', 'Ocurrió un error en el servidor. Intenta de nuevo.'));
        }
      });
    };

    const attach = (room: Room, player: Player): void => {
      const previous = bound.get(player.id);
      if (previous && previous !== socket.id) {
        // Otra pestaña de la misma persona: la anterior se desconecta sin marcarla ausente.
        bound.set(player.id, socket.id);
        sockets().get(previous)?.disconnect(true);
      }
      bound.set(player.id, socket.id);
      data.playerId = player.id;
      room.setConnected(player.id, true);
    };

    /** Auditoría y jugador de este socket. */
    const mine = (reply: Reply): { room: Room; player: Player } | null => {
      const room = data.playerId ? hub.roomOf(data.playerId) : undefined;
      const player = room && data.playerId ? room.getPlayer(data.playerId) : undefined;
      if (!room || !player) {
        reply(fail('NOT_JOINED'));
        return null;
      }
      return { room, player };
    };

    bind('player:join', joinPayloadSchema, ({ name }, reply) => {
      const res = hub.join(name);
      if (!res.ok) return reply(res);
      const { room, player } = res.data;
      attach(room, player);
      reply(ok(welcomeFor(room, player)));
      socket.emit('state:update', room.publicState());
      socket.emit('match:update', hub.matchInfo());
    });

    bind('player:rejoin', rejoinPayloadSchema, ({ token }, reply) => {
      const found = hub.findByToken(token);
      if (!found) return reply(fail('UNKNOWN_TOKEN'));
      attach(found.room, found.player);
      reply(ok(welcomeFor(found.room, found.player)));
      socket.emit('state:update', found.room.publicState());
      socket.emit('match:update', hub.matchInfo());
    });

    bind('viewer:join', emptyPayloadSchema, (_p, reply) => {
      void socket.join(ROOM_VIEWERS);
      reply(ok({ catalog }));
      socket.emit('facilitator:state', hub.facilitatorState());
    });

    bind('facilitator:auth', facilitatorAuthSchema, ({ pin: given }, reply) => {
      const ip = clientIp(
        socket.handshake.address,
        socket.handshake.headers['x-forwarded-for'],
        trustProxy,
      );
      if (guard && guard.lockedFor(ip) > 0) {
        reply(fail('BAD_PIN', 'Demasiados intentos desde tu conexión. Espera unos minutos.'));
        return;
      }
      if (data.badPins >= 5) {
        reply(fail('BAD_PIN', 'Demasiados intentos. Recarga la página para volver a intentar.'));
        socket.disconnect(true);
        return;
      }
      if (!pinMatches(given, pin)) {
        data.badPins++;
        guard?.failure(ip);
        return reply(fail('BAD_PIN'));
      }
      guard?.success(ip);
      data.facilitator = true;
      void socket.join(ROOM_FACILITATORS);
      reply(ok({ catalog }));
      socket.emit('facilitator:state', hub.facilitatorState());
    });

    // El docente controla la partida común: iniciar, pausar, reanudar, terminar o abrir una nueva sala.
    bind('facilitator:action', facilitatorActionSchema, ({ action }, reply) => {
      if (!data.facilitator) return reply(fail('NOT_AUTHORIZED'));
      let res: AckResponse<null> = ok(null);
      switch (action) {
        case 'start':
          res = hub.startAll();
          if (res.ok) log('El docente inició la partida.');
          break;
        case 'pause':
          res = hub.pauseAll();
          break;
        case 'resume':
          res = hub.resumeAll();
          break;
        case 'end':
          hub.endAll();
          break;
        case 'reset':
          hub.clear();
          break;
        default:
          res = fail('INVALID_ACTION');
      }
      reply(res);
      flush();
    });

    bind('facilitator:settings', gameSettingsSchema, (settings, reply) => {
      if (!data.facilitator) return reply(fail('NOT_AUTHORIZED'));
      const res = hub.updateSettings(settings);
      if (res.ok) log('Configuración de la auditoría actualizada por el docente.');
      reply(res);
      flush();
    });

    // Acción del propio jugador: terminar su auditoría antes de tiempo.
    bind('audit:end', emptyPayloadSchema, (_p, reply) => {
      const m = mine(reply);
      if (m) reply(m.room.facilitatorAction('end'));
    });

    bind('practice:request', emptyPayloadSchema, (_p, reply) => {
      const m = mine(reply);
      if (m) reply(m.room.practiceRequest(m.player.id));
    });
    bind('practice:submit', taskSubmitSchema, (payload, reply) => {
      const m = mine(reply);
      if (m) reply(m.room.practiceSubmit(m.player.id, payload));
    });
    bind('dept:enter', deptEnterSchema, ({ department }, reply) => {
      const m = mine(reply);
      if (m) reply(m.room.enterDepartment(m.player.id, department));
    });
    bind('task:request', taskRequestSchema, ({ taskId }, reply) => {
      const m = mine(reply);
      if (m) reply(m.room.taskRequest(m.player.id, taskId));
    });
    bind('evidence:inspect', inspectSchema, (payload, reply) => {
      const m = mine(reply);
      if (m) reply(m.room.inspectRecord(m.player.id, payload));
    });
    bind('task:submit', taskSubmitSchema, (payload, reply) => {
      const m = mine(reply);
      if (m) reply(m.room.taskSubmit(m.player.id, payload));
    });

    socket.on('disconnect', () => {
      const id = data.playerId;
      if (id && bound.get(id) === socket.id) {
        bound.delete(id);
        hub.roomOf(id)?.setConnected(id, false);
      }
    });
  });

  return {
    flush,
    stop() {
      clearInterval(clock);
      clearInterval(backups);
      if (flushTimer) clearTimeout(flushTimer);
    },
  };
}
