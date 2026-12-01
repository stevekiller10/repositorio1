import { createHash, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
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
import { workbookBufferOffThread } from '../export/excel-pool';
import { writeBackupAsync } from '../export/session';
import type { Room } from '../room/Room';
import type { Player } from '../room/types';
import type { Content } from '../content/loader';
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

export function pinMatches(given: string, expected: string): boolean {
  const a = createHash('sha256').update(given).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

export interface SocketLayerOptions {
  io: IO;
  room: Room;
  content: Content;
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
  const { io, room, content, catalog, pin, dataDir, log, guard, trustProxy = false } = opts;
  /** playerId -> id de socket vigente */
  const bound = new Map<string, string>();

  const sockets = () => io.sockets.sockets as Map<string, Sock>;
  const socketOf = (playerId: string): Sock | undefined => {
    const id = bound.get(playerId);
    return id ? sockets().get(id) : undefined;
  };

  // ---------- Difusión ----------
  // Con 25 jugadores cada acción cambia el estado: se agrupan los cambios y se difunde como mucho cada
  // MIN_BROADCAST_MS (cada envío son 25 escrituras de red). El informe no viaja en la difusión periódica:
  // llega una vez con game:end y a quien entra o reconecta.
  const MIN_BROADCAST_MS = 400;
  let flushTimer: NodeJS.Timeout | null = null;
  let lastFlushAt = 0;
  let coverageDirty = false;
  const flush = () => {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    lastFlushAt = Date.now();
    if (coverageDirty) {
      coverageDirty = false;
      io.emit('coverage:update', { ...room.coverage(), at: Date.now() });
    }
    io.emit('state:update', { ...room.publicState(), report: null });
    io.to(ROOM_FACILITATORS).emit('facilitator:state', room.facilitatorState());
  };
  const scheduleFlush = () => {
    if (flushTimer) return;
    const wait = Math.max(120, MIN_BROADCAST_MS - (Date.now() - lastFlushAt));
    flushTimer = setTimeout(flush, wait);
  };

  room.on('dirty', scheduleFlush);
  room.on('coverage', () => {
    coverageDirty = true;
    scheduleFlush();
  });
  room.on('self', (playerId) => {
    const self = room.selfState(playerId);
    if (self) socketOf(playerId)?.emit('player:self', self);
  });
  room.on('closed', (playerId, instanceId) =>
    socketOf(playerId)?.emit('task:closed', { instanceId }),
  );
  room.on('incident:start', (p) => io.emit('incident:start', p));
  room.on('incident:progress', (p) => io.emit('incident:progress', p));
  room.on('incident:end', (p) => io.emit('incident:end', p));

  // Los respaldos se escriben en orden y sin bloquear el bucle de eventos.
  let backupChain: Promise<unknown> = Promise.resolve();
  const persist = (final: boolean) => {
    try {
      backupChain = backupChain
        .then(() => writeBackupAsync(dataDir, room))
        .catch((err: unknown) => log(`No se pudo guardar el respaldo: ${String(err)}`));
      if (final && room.report) {
        const target = path.join(dataDir, `${room.session.id}.xlsx`);
        void workbookBufferOffThread(
          { report: room.report, players: [...room.session.players.values()], content },
          'all',
        )
          .then((buf) => fs.promises.writeFile(target, buf))
          .catch((err: unknown) => log(`No se pudo guardar el Excel de la sesión: ${String(err)}`));
      }
    } catch (err) {
      log(`No se pudo guardar el respaldo: ${String(err)}`);
    }
  };
  room.on('ended', (report) => {
    io.emit('game:end', report);
    flush();
    persist(true);
  });
  room.on('reset', flush);

  // Un error en una vuelta del reloj no debe tumbar el proceso (se perdería la partida de todos):
  // se registra y la siguiente vuelta lo vuelve a intentar.
  const clock = setInterval(() => {
    try {
      room.tick();
    } catch (err) {
      log(
        `Error en el reloj de la partida: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`,
      );
    }
    // Con la partida en marcha se difunde el reloj si no hubo otra difusión en el último segundo; fuera de
    // juego (sala, pausa, fin) el estado no cambia solo y basta con difundir los cambios.
    if (room.session.state === 'PLAYING' && Date.now() - lastFlushAt >= STATE_BROADCAST_MS - 100) {
      flush();
    }
  }, STATE_BROADCAST_MS);
  const backups = setInterval(() => {
    const st = room.session.state;
    if (st === 'TUTORIAL' || st === 'PLAYING' || st === 'PAUSED') persist(false);
  }, BACKUP_INTERVAL_MS);

  // ---------- Conexiones ----------
  const welcomeFor = (player: Player): Welcome => ({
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

    const attach = (player: Player): void => {
      const previous = bound.get(player.id);
      if (previous && previous !== socket.id) {
        // Otra pestaña del mismo jugador: la anterior se desconecta sin marcarlo ausente.
        bound.set(player.id, socket.id);
        sockets().get(previous)?.disconnect(true);
      }
      bound.set(player.id, socket.id);
      data.playerId = player.id;
      room.setConnected(player.id, true);
    };

    const playerOf = (reply: Reply): Player | null => {
      const p = data.playerId ? room.getPlayer(data.playerId) : undefined;
      if (!p) {
        reply(fail('NOT_JOINED'));
        return null;
      }
      return p;
    };

    bind('player:join', joinPayloadSchema, ({ name }, reply) => {
      const res = room.join(name);
      if (!res.ok) return reply(res);
      attach(res.data);
      reply(ok(welcomeFor(res.data)));
      socket.emit('state:update', room.publicState());
    });

    bind('player:rejoin', rejoinPayloadSchema, ({ token }, reply) => {
      const p = room.findByToken(token);
      if (!p) return reply(fail('UNKNOWN_TOKEN'));
      attach(p);
      reply(ok(welcomeFor(p)));
      socket.emit('state:update', room.publicState());
    });

    bind('viewer:join', emptyPayloadSchema, (_p, reply) => {
      reply(ok({ catalog }));
      socket.emit('state:update', room.publicState());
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
      socket.emit('state:update', room.publicState());
      socket.emit('facilitator:state', room.facilitatorState());
    });

    bind('facilitator:action', facilitatorActionSchema, ({ action }, reply) => {
      if (!data.facilitator) return reply(fail('NOT_AUTHORIZED'));
      const res = room.facilitatorAction(action);
      if (res.ok && (action === 'pause' || action === 'resume')) persist(false);
      reply(res);
      flush();
    });

    bind('facilitator:settings', gameSettingsSchema, (settings, reply) => {
      if (!data.facilitator) return reply(fail('NOT_AUTHORIZED'));
      const res = room.updateSettings(settings);
      if (res.ok) log('Configuración de la partida actualizada por el facilitador.');
      reply(res);
      flush();
    });

    bind('practice:request', emptyPayloadSchema, (_p, reply) => {
      const p = playerOf(reply);
      if (p) reply(room.practiceRequest(p.id));
    });
    bind('practice:submit', taskSubmitSchema, (payload, reply) => {
      const p = playerOf(reply);
      if (p) reply(room.practiceSubmit(p.id, payload));
    });
    bind('dept:enter', deptEnterSchema, ({ department }, reply) => {
      const p = playerOf(reply);
      if (p) reply(room.enterDepartment(p.id, department));
    });
    bind('task:request', taskRequestSchema, ({ taskId }, reply) => {
      const p = playerOf(reply);
      if (p) reply(room.taskRequest(p.id, taskId));
    });
    bind('task:submit', taskSubmitSchema, (payload, reply) => {
      const p = playerOf(reply);
      if (p) reply(room.taskSubmit(p.id, payload));
    });

    socket.on('disconnect', () => {
      const id = data.playerId;
      if (id && bound.get(id) === socket.id) {
        bound.delete(id);
        room.setConnected(id, false);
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
