import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { randomInt } from 'node:crypto';
import express from 'express';
import QRCode from 'qrcode';
import { Server } from 'socket.io';
import { DEFAULT_PORT, GAME_NAME, defaultGameSettings } from '@auditas/shared';
import type { ClientToServerEvents, ServerToClientEvents } from '@auditas/shared';
import { buildCatalog, loadContent } from './content/loader';
import type { Content } from './content/loader';
import { exportFileName, workbookBuffer } from './export/excel';
import { lanAddresses } from './net';
import { AuthGuard, clientIp, strongPin } from './security';
import { findRestorableAll, restoreBackup } from './export/session';
import { Hub } from './room/Hub';
import { attachSockets, pinMatches } from './sockets/handlers';

export interface ServerOptions {
  port?: number;
  pin?: string;
  contentDir: string;
  dataDir: string;
  clientDir?: string;
  matchSeconds?: number;
  maxPlayers?: number;
  /** Restaurar la última sesión sin terminar (por defecto sí). */
  restore?: boolean;
  quiet?: boolean;
  /** Dirección pública (p. ej. https://juego.midominio.com): se usa en el QR en lugar de la IP local. */
  publicUrl?: string;
  /** Hay un proxy inverso (Nginx, Caddy, la plataforma) delante: se confía en X-Forwarded-*. */
  trustProxy?: boolean;
  /** Contenido ya cargado (pruebas). Si falta, se lee de contentDir. */
  content?: Content;
}

export interface RunningServer {
  port: number;
  pin: string;
  hub: Hub;
  content: Content;
  joinUrls: string[];
  close(): Promise<void>;
}

export async function startServer(opts: ServerOptions): Promise<RunningServer> {
  const log = (msg: string) => {
    if (!opts.quiet) console.log(msg);
  };

  let content = opts.content ?? null;
  if (!content) {
    const loaded = loadContent(opts.contentDir);
    if (!loaded.content) {
      throw new Error(`Contenido inválido:\n - ${loaded.errors.join('\n - ')}`);
    }
    for (const w of loaded.warnings) log(`Aviso: ${w}`);
    content = loaded.content;
  }
  const catalog = buildCatalog(content);
  const publicUrl = opts.publicUrl?.replace(/\/+$/, '');
  const pin =
    opts.pin ?? (publicUrl ? strongPin((n) => randomInt(n)) : String(randomInt(100000, 1000000)));
  const guard = new AuthGuard();
  const trustProxy = opts.trustProxy === true;

  const settings = defaultGameSettings(opts.matchSeconds);
  if (opts.maxPlayers) settings.maxPlayers = opts.maxPlayers;
  const hub = new Hub(content, { settings });

  if (opts.restore !== false) {
    // Las auditorías en curso quedan en pausa hasta que su dueño vuelva; las terminadas conservan su informe.
    const backups = findRestorableAll(opts.dataDir, 12 * 60 * 60 * 1000, Date.now());
    for (const backup of backups) {
      const room = hub.createEmptyRoom();
      restoreBackup(room, backup);
      hub.adopt(room);
    }
    if (backups.length > 0) log(`Se restauraron ${backups.length} auditorías desde el respaldo.`);
  }

  const app = express();
  app.disable('x-powered-by');
  if (trustProxy) app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (publicUrl?.startsWith('https://')) {
      res.setHeader('Strict-Transport-Security', 'max-age=15552000');
    }
    next();
  });

  const port = opts.port ?? DEFAULT_PORT;
  const joinUrlsFor = (p: number) =>
    publicUrl ? [publicUrl] : lanAddresses().map((ip) => `http://${ip}:${p}`);

  app.get('/api/health', (_req, res) => {
    const panel = hub.facilitatorState().stats;
    res.json({
      ok: true,
      audits: panel.total,
      connected: panel.connected,
      playing: panel.playing,
      finished: panel.finished,
      uptimeSec: Math.round(process.uptime()),
    });
  });

  app.get('/api/info', (_req, res) => {
    const urls = joinUrlsFor(actualPort());
    res.json({
      gameName: GAME_NAME,
      joinUrls: urls.length > 0 ? urls : [`http://localhost:${actualPort()}`],
    });
  });

  app.get('/api/qr.svg', async (req, res) => {
    const urls = joinUrlsFor(actualPort());
    const all = urls.length > 0 ? urls : [`http://localhost:${actualPort()}`];
    const idx = Math.min(all.length - 1, Math.max(0, Number(req.query.i) || 0));
    const svg = await QRCode.toString(all[idx]!, {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
    });
    res.type('image/svg+xml').send(svg);
  });

  app.get('/api/export', async (req, res) => {
    const ip = clientIp(req.socket.remoteAddress, req.headers['x-forwarded-for'], trustProxy);
    if (guard.lockedFor(ip) > 0) {
      res.status(429).json({ error: 'Demasiados intentos. Espera unos minutos.' });
      return;
    }
    const given = String(req.header('x-facilitator-pin') ?? '');
    if (!pinMatches(given, pin)) {
      guard.failure(ip);
      res.status(401).json({ error: 'PIN incorrecto.' });
      return;
    }
    guard.success(ip);
    const started = hub.rooms().filter((r) => r.session.startedAt !== null);
    if (started.length === 0) {
      res.status(409).json({ error: 'Todavía no hay resultados: nadie ha iniciado su auditoría.' });
      return;
    }
    try {
      const at = Date.now();
      const entries = started.map((r) => ({
        report: hub.reportOf(r),
        player: [...r.session.players.values()][0]!,
        state: r.session.state,
      }));
      const buf = await workbookBuffer({ entries, content: content!, at });
      res
        .type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        .setHeader('Content-Disposition', `attachment; filename="${exportFileName(at)}"`)
        .send(buf);
    } catch (err) {
      log(`Error al exportar: ${String(err)}`);
      res.status(500).json({ error: 'No se pudo generar el Excel.' });
    }
  });

  const clientDir = opts.clientDir;
  if (clientDir && fs.existsSync(path.join(clientDir, 'index.html'))) {
    app.use(express.static(clientDir, { index: false, maxAge: '1h' }));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(clientDir, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res
        .status(503)
        .type('text/plain; charset=utf-8')
        .send('El cliente no está compilado. Ejecuta "npm run build" antes de "npm start".');
    });
  }

  const httpServer = http.createServer(app);
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    // Mensajes pequeños; se limita el tamaño para evitar abusos.
    maxHttpBufferSize: 64 * 1024,
    pingInterval: 10_000,
    pingTimeout: 20_000,
    cors: { origin: false },
  });

  const layer = attachSockets({
    io,
    hub,
    catalog,
    pin,
    dataDir: opts.dataDir,
    log,
    guard,
    trustProxy,
  });

  await new Promise<void>((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(port, '0.0.0.0', () => resolve());
  });
  const actualPort = (): number => {
    const addr = httpServer.address();
    return typeof addr === 'object' && addr ? addr.port : port;
  };

  return {
    port: actualPort(),
    pin,
    hub,
    content,
    joinUrls: joinUrlsFor(actualPort()),
    async close() {
      layer.stop();
      await new Promise<void>((resolve) => {
        void io.close(() => resolve());
      });
    },
  };
}
