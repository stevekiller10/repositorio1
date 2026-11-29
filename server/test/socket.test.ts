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
  FacilitatorState,
  MatchInfo,
  RecordOpened,
  Report,
  ServerToClientEvents,
  TaskCard,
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

const content = () => server.content;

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

/** Entra a la sala de espera y hace la práctica (la partida la inicia el docente). */
async function startPlayer(name: string): Promise<{ s: Client; w: Welcome }> {
  const s = await open();
  const w = unwrap(await call<Welcome>(s, 'player:join', { name }));
  const practice = unwrap(await call<TaskInstancePublic>(s, 'practice:request', {}));
  unwrap(
    await call<TaskResult>(s, 'practice:submit', {
      instanceId: practice.instanceId,
      answers: practice.evidences.map((e) => ({
        evidenceId: e.id,
        given: 'conformidad',
        choice: null,
      })),
    }),
  );
  return { s, w };
}

describe('servidor por sockets (partida común, avance individual)', () => {
  it('un cliente sin PIN no puede usar acciones del docente', async () => {
    const anon = await open();
    const res = await call(anon, 'facilitator:action', { action: 'end' });
    expect(!res.ok && res.error.code).toBe('NOT_AUTHORIZED');
    const badPin = await call(anon, 'facilitator:auth', { pin: 'incorrecto' });
    expect(!badPin.ok && badPin.error.code).toBe('BAD_PIN');
  });

  it('valida los mensajes con zod', async () => {
    const c = await open();
    const res = await call(c, 'player:join', { name: 123 });
    expect(!res.ok && res.error.code).toBe('INVALID_PAYLOAD');
  });

  it('no se puede pedir tareas antes de empezar la auditoría', async () => {
    const s = await open();
    unwrap(await call<Welcome>(s, 'player:join', { name: 'Madrugador' }));
    const early = await call(s, 'dept:enter', { department: 'seguridad' });
    expect(!early.ok && early.error.code).toBe('GAME_NOT_PLAYING');
  });

  it('ciclo individual: investigar, entregar, autoevaluar, reconectar, terminar y exportar', async () => {
    const fac = await open();
    unwrap(await call(fac, 'facilitator:auth', { pin: 'secreto1' }));

    const alice = await startPlayer('Alice');
    const bob = await startPlayer('Bob');
    expect(alice.w.token).not.toBe(bob.w.token);
    // Sala de espera: nadie puede jugar hasta que el docente inicie la partida.
    const waiting = await call(alice.s, 'dept:enter', { department: 'seguridad' });
    expect(!waiting.ok && waiting.error.code).toBe('GAME_NOT_PLAYING');
    const noPin = await call(alice.s, 'facilitator:action', { action: 'start' });
    expect(!noPin.ok && noPin.error.code).toBe('NOT_AUTHORIZED');
    // Inicio simultáneo: todos reciben el marcador con la fase en juego.
    const started = (c: Client) =>
      new Promise<MatchInfo>((resolve) => {
        c.on('match:update', (m) => m.phase === 'PLAYING' && resolve(m));
      });
    const aliceStart = started(alice.s);
    const bobStart = started(bob.s);
    unwrap(await call(fac, 'facilitator:action', { action: 'start' }));
    const [mA, mB] = await Promise.all([aliceStart, bobStart]);
    expect(mA.players.map((p) => p.name)).toEqual(expect.arrayContaining(['Alice', 'Bob']));
    expect(mB.remainingMs).toBeGreaterThan(0);
    const again = await call(fac, 'facilitator:action', { action: 'start' });
    expect(again.ok).toBe(false); // ya empezó
    await new Promise((r) => setTimeout(r, 1100)); // respeta el límite de mensajes por segundo
    // El catálogo no contiene respuestas.
    expect(JSON.stringify(alice.w.catalog)).not.toMatch(/"answer"|"why"|"finding"|"distractors"/);

    const cards = unwrap(
      await call<TaskCard[]>(alice.s, 'dept:enter', { department: 'seguridad' }),
    );
    // Cualquier tarea del departamento está disponible desde el principio.
    expect(cards.every((c) => c.status === 'available')).toBe(true);
    const target = cards[2]!;
    const inst = unwrap(
      await call<TaskInstancePublic>(alice.s, 'task:request', { taskId: target.taskId }),
    );
    // CA-05: la instancia no trae respuestas, motivos ni el contenido de los registros.
    expect(JSON.stringify(inst)).not.toMatch(/"answer"|"why"|"finding"|"distractors"|"detail"/);

    // Investigar: solo 2 registros por caso.
    const first = inst.evidences[0]!;
    const r1 = unwrap(
      await call<RecordOpened>(alice.s, 'evidence:inspect', {
        instanceId: inst.instanceId,
        evidenceId: first.id,
        recordId: first.records[0]!.id,
      }),
    );
    expect(r1.detail.length).toBeGreaterThan(0);
    expect(r1.queriesLeft).toBe(1);
    unwrap(
      await call<RecordOpened>(alice.s, 'evidence:inspect', {
        instanceId: inst.instanceId,
        evidenceId: first.id,
        recordId: first.records[1]!.id,
      }),
    );
    const third = await call(alice.s, 'evidence:inspect', {
      instanceId: inst.instanceId,
      evidenceId: first.id,
      recordId: first.records[2]!.id,
    });
    expect(!third.ok).toBe(true);
    // Abrir de nuevo uno ya consultado no gasta otra consulta.
    const reopened = unwrap(
      await call<RecordOpened>(alice.s, 'evidence:inspect', {
        instanceId: inst.instanceId,
        evidenceId: first.id,
        recordId: first.records[0]!.id,
      }),
    );
    expect(reopened.queriesLeft).toBe(0);
    // Bob no puede consultar la instancia de Alice.
    const stolenInspect = await call(bob.s, 'evidence:inspect', {
      instanceId: inst.instanceId,
      evidenceId: first.id,
      recordId: first.records[0]!.id,
    });
    expect(!stolenInspect.ok).toBe(true);

    // Reconexión con el mismo token: restaura la tarea abierta.
    alice.s.close();
    await new Promise((r) => setTimeout(r, 150));
    const alice2 = await open();
    const back = unwrap(await call<Welcome>(alice2, 'player:rejoin', { token: alice.w.token }));
    expect(back.playerId).toBe(alice.w.playerId);
    expect(back.instance?.instanceId).toBe(inst.instanceId);

    // Entrega con las respuestas correctas (se leen del contenido, solo en la prueba).
    const task = content().taskById.get(inst.taskId)!;
    const payload = {
      instanceId: inst.instanceId,
      answers: inst.evidences.map((e) => ({
        evidenceId: e.id,
        given: task.evidences.find((x) => x.id === e.id)!.answer,
        choice: e.options.find(
          (o) => o.text === task.evidences.find((x) => x.id === e.id)!.finding,
        )!.id,
      })),
    };
    const result = unwrap(await call<TaskResult>(alice2, 'task:submit', payload));
    expect(result.nc).toBe('none');
    // Decisión y hallazgo correctos en todos los casos: puntos de razonamiento completos.
    expect(result.items.every((i) => i.findingOk && i.finding.length > 0)).toBe(true);
    expect(result.reasoningPoints).toBe(result.reasoningMax);
    expect(result.items[0]!.records.some((r) => r.consulted)).toBe(true);
    // Un envío doble se rechaza; otro jugador no puede enviar la instancia ajena.
    const dup = await call(alice2, 'task:submit', payload);
    expect(!dup.ok && dup.error.code).toBe('ALREADY_SUBMITTED');
    const stolen = await call(bob.s, 'task:submit', payload);
    expect(!stolen.ok).toBe(true);

    // La tarea hecha no se puede repetir, pero las demás siguen disponibles.
    const repeat = await call(alice2, 'task:request', { taskId: target.taskId });
    expect(!repeat.ok && repeat.error.code).toBe('TASK_DONE');
    const after = unwrap(await call<TaskCard[]>(alice2, 'dept:enter', { department: 'seguridad' }));
    expect(after.map((c) => c.status).filter((s) => s === 'done')).toHaveLength(1);

    // Cada persona tiene su propia auditoría: lo de Alice no cuenta en la de Bob.
    const bobCards = unwrap(
      await call<TaskCard[]>(bob.s, 'dept:enter', { department: 'seguridad' }),
    );
    expect(bobCards.every((c) => c.status === 'available')).toBe(true);

    // Alice termina su auditoría y recibe su informe; la de Bob sigue.
    const reportPromise = new Promise<Report>((resolve) => alice2.once('game:end', resolve));
    unwrap(await call(alice2, 'audit:end', {}));
    const report = await reportPromise;
    expect(report.summary.name).toBe('Alice');
    expect(report.totalTasks).toBe(1);
    const panel = await new Promise<FacilitatorState>((resolve) => {
      fac.once('facilitator:state', resolve);
    });
    expect(panel.players.map((p) => p.name)).toEqual(expect.arrayContaining(['Alice', 'Bob']));
    expect(panel.players.find((p) => p.name === 'Bob')!.audit).toBe('PLAYING');

    // El docente descarga el Excel de todos; sin PIN se rechaza.
    const res = await fetch(`http://localhost:${server.port}/api/export`, {
      headers: { 'x-facilitator-pin': 'secreto1' },
    });
    expect(res.status).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(await res.arrayBuffer()) as never);
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      'Resumen',
      'Resultados',
      'Detalle',
      'Controles',
      'No conformidades',
    ]);
    expect(wb.getWorksheet('Resultados')!.rowCount).toBe(4); // encabezado + Alice, Bob y Madrugador (sala de espera)
    const detail = wb.getWorksheet('Detalle')!;
    expect(String(detail.getRow(2).getCell(12).value)).toBe('Sí');
    const denied = await fetch(`http://localhost:${server.port}/api/export`);
    expect(denied.status).toBe(401);

    // El docente termina las que siguen en curso y luego borra los resultados.
    unwrap(await call(fac, 'facilitator:action', { action: 'end' }));
    const cleared = new Promise<void>((resolve) => bob.s.once('audit:cleared', () => resolve()));
    unwrap(await call(fac, 'facilitator:action', { action: 'reset' }));
    await cleared;
    const gone = await open();
    const rejoin = await call(gone, 'player:rejoin', { token: alice.w.token });
    expect(!rejoin.ok && rejoin.error.code).toBe('UNKNOWN_TOKEN');
    expect(fs.readdirSync(dataDir).filter((f) => f.endsWith('.json'))).toHaveLength(0);
  });

  it('GET /api/health responde', async () => {
    const res = await fetch(`http://localhost:${server.port}/api/health`);
    expect(((await res.json()) as { ok: boolean }).ok).toBe(true);
  });
});
