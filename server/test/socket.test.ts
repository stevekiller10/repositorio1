import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { io as connect } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import type {
  AckResponse,
  ClientToServerEvents,
  ServerToClientEvents,
  TaskInstancePublic,
  TaskResult,
  Welcome,
} from '@auditas/shared';
import { startServer } from '../src/index';
import type { RunningServer } from '../src/index';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

const root = path.resolve(__dirname, '..', '..');
let server: RunningServer;
let dataDir: string;
const clients: Client[] = [];

function open(): Promise<Client> {
  const s: Client = connect(`http://localhost:${server.port}`, {
    transports: ['websocket'],
    forceNew: true,
  });
  clients.push(s);
  return new Promise((resolve, reject) => {
    s.once('connect', () => resolve(s));
    s.once('connect_error', reject);
  });
}

function call<T>(s: Client, event: string, payload: unknown): Promise<AckResponse<T>> {
  return new Promise((resolve) => {
    (s as unknown as Socket).emit(event, payload, (res: AckResponse<T>) => resolve(res));
  });
}

function unwrap<T>(res: AckResponse<T>): T {
  if (!res.ok) throw new Error(`${res.error.code}: ${res.error.message}`);
  return res.data;
}

beforeAll(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'auditas-data-'));
  server = await startServer({
    port: 0,
    pin: 'secreto1',
    contentDir: path.join(root, 'content'),
    dataDir,
    quiet: true,
    restore: false,
  });
});

afterAll(async () => {
  for (const c of clients) c.close();
  await server.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

describe('servidor por sockets', () => {
  it('un cliente sin PIN no puede ejecutar acciones del facilitador', async () => {
    const anon = await open();
    const res = await call(anon, 'facilitator:action', { action: 'start' });
    expect(!res.ok && res.error.code).toBe('NOT_AUTHORIZED');
    const badPin = await call(anon, 'facilitator:auth', { pin: 'incorrecto' });
    expect(!badPin.ok && badPin.error.code).toBe('BAD_PIN');
    expect(server.room.session.state).toBe('LOBBY');
  });

  it('valida los mensajes con zod', async () => {
    const c = await open();
    const res = await call(c, 'player:join', { name: 123 });
    expect(!res.ok && res.error.code).toBe('INVALID_PAYLOAD');
  });

  it('ciclo completo: unirse, jugar, reconectar, terminar y exportar', async () => {
    const fac = await open();
    unwrap(await call(fac, 'facilitator:auth', { pin: 'secreto1' }));

    const alice = await open();
    const bob = await open();
    const wa = unwrap(await call<Welcome>(alice, 'player:join', { name: 'Alice' }));
    const wb = unwrap(await call<Welcome>(bob, 'player:join', { name: 'Bob' }));
    expect(wa.token).not.toBe(wb.token);
    // El catálogo que recibe el jugador no contiene respuestas.
    expect(JSON.stringify(wa.catalog)).not.toMatch(/"answer"|"why"/);

    unwrap(await call(fac, 'facilitator:action', { action: 'tutorial' }));
    const practice = unwrap(await call<TaskInstancePublic>(alice, 'practice:request', {}));
    expect(practice.evidences).toHaveLength(2);
    unwrap(
      await call<TaskResult>(alice, 'practice:submit', {
        instanceId: practice.instanceId,
        answers: practice.evidences.map((e) => ({ evidenceId: e.id, given: 'conformidad' })),
      }),
    );

    unwrap(await call(fac, 'facilitator:action', { action: 'start' }));
    unwrap(await call(alice, 'dept:enter', { department: 'seguridad' }));
    const inst = unwrap(
      await call<TaskInstancePublic>(alice, 'task:request', { taskId: 'seg-01-gafetes-autoridad' }),
    );
    // CA-05: la instancia no trae respuestas ni motivos.
    expect(JSON.stringify(inst)).not.toMatch(/"answer"|"why"/);

    // Reconexión con el mismo token: restaura estado y la tarea abierta.
    alice.close();
    await new Promise((r) => setTimeout(r, 150));
    expect(server.room.getPlayer(wa.playerId)!.connected).toBe(false);
    const alice2 = await open();
    const back = unwrap(await call<Welcome>(alice2, 'player:rejoin', { token: wa.token }));
    expect(back.playerId).toBe(wa.playerId);
    expect(back.instance?.instanceId).toBe(inst.instanceId);

    const payload = {
      instanceId: inst.instanceId,
      answers: inst.evidences.map((e) => ({ evidenceId: e.id, given: 'no_conformidad' })),
    };
    const result = unwrap(await call<TaskResult>(alice2, 'task:submit', payload));
    expect(result.items.every((i) => typeof i.why === 'string' && i.why.length > 0)).toBe(true);
    expect(result.totalPoints).toBe(back.self.points + result.points);
    // Un envío doble se rechaza.
    const dup = await call(alice2, 'task:submit', payload);
    expect(!dup.ok && dup.error.code).toBe('ALREADY_SUBMITTED');
    // Otro jugador no puede enviar la instancia de alguien más.
    const stolen = await call(bob, 'task:submit', payload);
    expect(!stolen.ok).toBe(true);

    const ended = new Promise((resolve) => fac.once('game:end', resolve));
    unwrap(await call(fac, 'facilitator:action', { action: 'end' }));
    await ended;

    for (const scope of ['all', 'podium']) {
      const res = await fetch(`http://localhost:${server.port}/api/export?scope=${scope}`, {
        headers: { 'x-facilitator-pin': 'secreto1' },
      });
      expect(res.status).toBe(200);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(Buffer.from(await res.arrayBuffer()) as never);
      expect(wb.worksheets.map((w) => w.name)).toEqual([
        'Resumen',
        'Ranking',
        'Detalle',
        'Controles',
        'No conformidades',
      ]);
      expect(wb.getWorksheet('Ranking')!.rowCount).toBeGreaterThan(1);
    }
    const denied = await fetch(`http://localhost:${server.port}/api/export?scope=all`);
    expect(denied.status).toBe(401);

    // El respaldo JSON y el Excel se guardan al terminar.
    await new Promise((r) => setTimeout(r, 300));
    const files = fs.readdirSync(dataDir);
    expect(files.some((f) => f.endsWith('.json'))).toBe(true);
    expect(files.some((f) => f.endsWith('.xlsx'))).toBe(true);
  });

  it('GET /api/health responde', async () => {
    const res = await fetch(`http://localhost:${server.port}/api/health`);
    expect(((await res.json()) as { ok: boolean }).ok).toBe(true);
  });
});
