// Prueba de carga: N clientes Socket.IO que entran, juegan con respuestas aleatorias y terminan la partida.
//   npm run bots -- --n 25 --fast            (servidor propio, partida corta)
//   npm run bots -- --n 25                    (servidor propio, partida real de 20 minutos)
//   npm run bots -- --n 25 --think 7000-15000 --rest 60000-90000   (ritmo de personas: la partida dura casi los 20 minutos)
//   npm run bots -- --n 25 --url http://IP:3000 --pin 1234   (contra un servidor ya en marcha)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';
import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import type {
  AckResponse,
  ClientToServerEvents,
  CoverageInfo,
  FacilitatorState,
  ServerToClientEvents,
  TaskCard,
  TaskInstancePublic,
  TaskResult,
  Welcome,
} from '@auditas/shared';
import { ANSWERS, DEPARTMENT_IDS, INCIDENT_DEPARTMENT } from '@auditas/shared';
import { startServer } from '../server/src/index';
import type { RunningServer } from '../server/src/index';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const flag = (name: string) => argv.includes(`--${name}`);
const opt = (name: string, fallback: string): string => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1]! : fallback;
};

const N = Number(opt('n', '25'));
const FAST = flag('fast');
const EXTERNAL_URL = opt('url', '');
const PIN = opt('pin', '123456');
const MATCH_SECONDS = Number(opt('seconds', FAST ? '300' : '2700'));

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]!;

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))]!;
}
const stats = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return { n: s.length, p50: percentile(s, 50), p95: percentile(s, 95), max: s[s.length - 1] ?? 0 };
};

const metrics = {
  openMs: [] as number[],
  submitMs: [] as number[],
  coverageLagMs: [] as number[],
  disconnects: 0,
  recovered: 0,
  stalls: [] as { atSec: number; ms: number }[],
  errors: [] as string[],
  tasksDone: 0,
};

function call<T>(s: Client, event: string, payload: unknown): Promise<AckResponse<T>> {
  return new Promise((resolve) => {
    const t = setTimeout(
      () =>
        resolve({ ok: false, error: { code: 'INVALID_ACTION', message: `timeout en ${event}` } }),
      10_000,
    );
    (s as unknown as Socket).emit(event, payload, (res: AckResponse<T>) => {
      clearTimeout(t);
      resolve(res);
    });
  });
}

class Bot {
  readonly socket: Client;
  welcome: Welcome | null = null;
  ended = false;
  tasks = 0;
  private incidentOpen = false;
  private gateOpen = true;
  private ready: Promise<void> = Promise.resolve();
  private release: () => void = () => undefined;
  private matchOver = false;
  /** Se resuelve cuando el docente inicia la partida. */
  readonly started: Promise<void>;

  constructor(
    readonly url: string,
    readonly name: string,
    readonly delays: { min: number; max: number; restMin: number; restMax: number },
  ) {
    this.socket = io(url, { transports: ['websocket'], forceNew: true, reconnection: true });
    this.started = new Promise<void>((resolve) => {
      this.socket.on('match:update', (m) => {
        if (m.phase === 'PLAYING') resolve();
      });
    });
    this.socket.on('coverage:update', (c: CoverageInfo & { at: number }) => {
      metrics.coverageLagMs.push(Math.max(0, Date.now() - c.at));
    });
    this.socket.on('incident:start', () => (this.incidentOpen = true));
    this.socket.on('incident:end', () => (this.incidentOpen = false));
    this.socket.on('game:end', () => {
      this.ended = true;
      this.matchOver = true;
    });
    this.socket.on('state:update', (s) => {
      if (s.state === 'ENDED') {
        this.matchOver = true;
        // Un jugador que volvió después del fin también recibe el informe con el estado.
        if (s.report) this.ended = true;
      }
    });
    this.socket.on('disconnect', () => {
      if (this.gateOpen) {
        this.gateOpen = false;
        this.ready = new Promise<void>((r) => (this.release = r));
      }
      if (!this.matchOver) metrics.disconnects++;
    });
    // Igual que el cliente real: al reconectar se vuelve a entrar con el token.
    this.socket.io.on('reconnect', () => void this.rejoin());
  }

  async connect(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      this.socket.once('connect', () => resolve());
      this.socket.once('connect_error', reject);
    });
    const res = await call<Welcome>(this.socket, 'player:join', { name: this.name });
    if (!res.ok) throw new Error(`${this.name}: ${res.error.message}`);
    this.welcome = res.data;
  }

  /** Como una persona: nunca más de unos 8 mensajes por segundo (el servidor limita a 10). */
  private lastSend = 0;

  private async send<T>(
    event: string,
    payload: unknown,
    track?: number[],
  ): Promise<AckResponse<T>> {
    await this.ready;
    const wait = this.lastSend + 125 - Date.now();
    this.lastSend = Math.max(Date.now(), this.lastSend + 125);
    if (wait > 0) await sleep(wait);
    const t0 = performance.now();
    const res = await call<T>(this.socket, event, payload);
    track?.push(performance.now() - t0);
    return res;
  }

  private async rejoin(): Promise<void> {
    try {
      if (!this.welcome) return;
      const res = await call<Welcome>(this.socket, 'player:rejoin', { token: this.welcome.token });
      if (res.ok) metrics.recovered++;
      else metrics.errors.push(`${this.name} rejoin: ${res.error.code}`);
    } finally {
      this.gateOpen = true;
      this.release();
    }
  }

  /** Investiga al azar, decide al azar y elige un hallazgo al azar, como una persona apurada. */
  private async answerCases(inst: TaskInstancePublic) {
    const out: { evidenceId: string; given: (typeof ANSWERS)[number]; choice: string }[] = [];
    for (const e of inst.evidences) {
      const wanted = Math.floor(rand(0, inst.queryLimit + 1));
      for (const r of [...e.records].sort(() => Math.random() - 0.5).slice(0, wanted)) {
        const res = await this.send('evidence:inspect', {
          instanceId: inst.instanceId,
          evidenceId: e.id,
          recordId: r.id,
        });
        if (!res.ok) metrics.errors.push(`${this.name} inspect: ${res.error.code}`);
      }
      out.push({
        evidenceId: e.id,
        given: pick(ANSWERS),
        choice: pick(e.options).id,
      });
    }
    return out;
  }

  /** Sala de espera: tutorial y práctica; luego espera la salida del docente y juega. */
  async run(): Promise<void> {
    await this.practice();
    await this.started;
    await this.playLoop();
  }

  async practice(): Promise<void> {
    const req = await this.send<TaskInstancePublic>('practice:request', {});
    if (!req.ok) return void metrics.errors.push(`${this.name} práctica: ${req.error.code}`);
    await sleep(rand(this.delays.min, this.delays.max));
    const res = await this.send<TaskResult>('practice:submit', {
      instanceId: req.data.instanceId,
      answers: await this.answerCases(req.data),
    });
    if (!res.ok) metrics.errors.push(`${this.name} práctica envío: ${res.error.code}`);
  }

  private exhausted = new Set<string>();

  async playLoop(): Promise<void> {
    while (!this.matchOver) {
      const dept =
        this.incidentOpen && Math.random() < 0.7 ? INCIDENT_DEPARTMENT : pick(DEPARTMENT_IDS);
      const enter = await this.send<TaskCard[]>('dept:enter', { department: dept });
      if (!enter.ok) {
        if (this.matchOver || enter.error.code === 'GAME_ENDED') break;
        if (enter.error.code === 'GAME_PAUSED') {
          await sleep(500);
          continue;
        }
        metrics.errors.push(`${this.name} dept:enter: ${enter.error.code}`);
        await sleep(500);
        continue;
      }
      // Libre elección: cualquier tarea pendiente del departamento, o el incidente si hay uno.
      const incident = enter.data.find((c) => c.isIncident);
      const pending = enter.data.filter((c) => c.status === 'available' && !c.isIncident);
      const card = incident ?? pick(pending);
      if (!card) {
        this.exhausted.add(dept);
        // Si ya no queda nada por hacer en ningún departamento, se espera a que cierre la auditoría.
        await sleep(this.exhausted.size >= DEPARTMENT_IDS.length ? 1000 : 100);
        continue;
      }
      this.exhausted.delete(dept);

      const req = await this.send<TaskInstancePublic>(
        'task:request',
        { taskId: card.taskId },
        metrics.openMs,
      );
      if (!req.ok) {
        if (this.matchOver) break;
        if (
          req.error.code !== 'INCIDENT_NOT_ACTIVE' &&
          req.error.code !== 'INCIDENT_ALREADY_JOINED'
        ) {
          metrics.errors.push(`${this.name} task:request: ${req.error.code}`);
        }
        await sleep(300);
        continue;
      }
      await sleep(req.data.evidences.length * rand(this.delays.min, this.delays.max));
      if (this.matchOver) break;
      const answers = await this.answerCases(req.data);
      const res = await this.send<TaskResult>(
        'task:submit',
        { instanceId: req.data.instanceId, answers },
        metrics.submitMs,
      );
      if (res.ok) {
        this.tasks++;
        metrics.tasksDone++;
      } else if (!['GAME_ENDED', 'ALREADY_SUBMITTED', 'GAME_PAUSED'].includes(res.error.code)) {
        metrics.errors.push(`${this.name} task:submit: ${res.error.code}`);
      }
      if (this.delays.restMax > 0) await sleep(rand(this.delays.restMin, this.delays.restMax));
    }
  }
}

async function main(): Promise<void> {
  let server: RunningServer | null = null;
  let url = EXTERNAL_URL;
  let dataDir = '';
  if (!url) {
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'auditas-bots-'));
    server = await startServer({
      port: 0,
      pin: PIN,
      contentDir: path.join(root, 'content'),
      dataDir,
      matchSeconds: MATCH_SECONDS,
      maxPlayers: Math.max(30, N),
      quiet: true,
      restore: false,
    });
    url = `http://localhost:${server.port}`;
  }
  console.log(
    `Prueba con ${N} bots contra ${url} (${FAST ? 'rápida' : 'real'}, partida de ${MATCH_SECONDS} s)`,
  );

  // Tiempo que "piensa" cada bot por evidencia (ms). Con --think 7000-15000 --rest 60000-90000 se acerca a una persona real.
  const think = opt('think', '').split('-').map(Number);
  const rest = opt('rest', '0-0').split('-').map(Number);
  const [restMin = 0, restMax = 0] = rest;
  const delays =
    think.length === 2 && think.every((n) => n > 0)
      ? { min: think[0]!, max: think[1]!, restMin, restMax }
      : FAST
        ? { min: 150, max: 450, restMin, restMax }
        : { min: 2500, max: 6000, restMin, restMax };
  const bots = Array.from(
    { length: N },
    (_, i) => new Bot(url, `Bot ${String(i + 1).padStart(2, '0')}`, delays),
  );
  await Promise.all(bots.map((b) => b.connect()));
  console.log(`  ${N} bots conectados.`);

  // Docente simulado: cuando todos terminaron la práctica inicia la partida común.
  const teacher: Client = io(url, { transports: ['websocket'], forceNew: true });
  await new Promise<void>((resolve, reject) => {
    teacher.once('connect', () => resolve());
    teacher.once('connect_error', reject);
  });
  const auth = await call<{ catalog: unknown }>(teacher, 'facilitator:auth', { pin: PIN });
  if (!auth.ok) throw new Error(`PIN del docente rechazado: ${auth.error.code}`);
  const run = Promise.all(bots.map((b) => b.run()));
  const waitReady = async () => {
    for (let i = 0; i < 600; i++) {
      const st = await new Promise<FacilitatorState>((resolve) => {
        teacher.once('facilitator:state', resolve);
      });
      if (st.players.length >= N && st.players.every((pl) => pl.stage === 'ready')) return;
    }
  };
  await waitReady();
  const startedAt = Date.now();
  const go = await call<null>(teacher, 'facilitator:action', { action: 'start' });
  if (!go.ok) throw new Error(`No se pudo iniciar la partida: ${go.error.code}`);
  console.log('  El docente inició la partida: todos juegan a la vez…');

  // Si todo el proceso se congela (suspensión del equipo, antivirus...), lo anotamos para no culpar al servidor.
  let lastBeat = Date.now();
  const beat = setInterval(() => {
    const now = Date.now();
    if (now - lastBeat > 3000) {
      const atSec = Math.round((now - startedAt) / 1000);
      metrics.stalls.push({ atSec, ms: now - lastBeat });
      console.log(
        `  ! el proceso estuvo bloqueado ${Math.round((now - lastBeat) / 1000)} s (a los ${atSec} s)`,
      );
    }
    lastBeat = now;
  }, 500);

  const progress = setInterval(() => {
    const s = Math.round((Date.now() - startedAt) / 1000);
    console.log(
      `  ${s}s · tareas completadas: ${metrics.tasksDone} · desconexiones: ${metrics.disconnects}`,
    );
  }, 30_000);
  await run;
  clearInterval(progress);
  clearInterval(beat);
  await sleep(500);
  process.stdout.write('\n');

  // Verificación del Excel (RF-12, CA-06)
  let excelOk = false;
  let excelDetail: string;
  try {
    const res = await fetch(`${url}/api/export`, {
      headers: { 'x-facilitator-pin': PIN },
    });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(await res.arrayBuffer()) as never);
    const names = wb.worksheets.map((w) => w.name);
    excelOk =
      res.ok &&
      ['Resumen', 'Resultados', 'Detalle', 'Controles', 'No conformidades'].every((n) =>
        names.includes(n),
      );
    excelDetail = `hojas: ${names.join(', ')} · estudiantes en Resultados: ${(wb.getWorksheet('Resultados')?.rowCount ?? 1) - 1}`;
  } catch (err) {
    excelDetail = String(err);
  }

  const finished = bots.filter((b) => b.ended).length;
  const perPlayer = bots.map((b) => b.tasks);
  const avgTasks = perPlayer.reduce((a, b) => a + b, 0) / Math.max(1, N);
  const open = stats(metrics.openMs);
  const submit = stats(metrics.submitMs);
  const cov = stats(metrics.coverageLagMs);
  const reports = server ? server.hub.rooms().map((r) => server.hub.reportOf(r)) : [];

  console.log('\nResultados');
  console.log(
    `  Bots que recibieron el informe final:   ${finished}/${N} (${Math.round((finished / N) * 100)} %)`,
  );
  console.log(
    `  Desconexiones durante la partida:        ${metrics.disconnects} (recuperadas con el token: ${metrics.recovered})`,
  );
  if (metrics.stalls.length) {
    console.log(
      `  Bloqueos del proceso (>3 s):             ${metrics.stalls.map((s) => `${s.ms} ms a los ${s.atSec} s`).join(', ')}`,
    );
  }
  console.log(
    `  Tareas completadas:                      ${metrics.tasksDone} (media ${avgTasks.toFixed(1)} por bot)`,
  );
  console.log(
    `  Apertura de tarea (ms):                  p50 ${open.p50.toFixed(0)} · p95 ${open.p95.toFixed(0)} · máx ${open.max.toFixed(0)}`,
  );
  console.log(
    `  Envío de tarea (ms):                     p50 ${submit.p50.toFixed(0)} · p95 ${submit.p95.toFixed(0)} · máx ${submit.max.toFixed(0)}`,
  );
  console.log(
    `  Difusión de cobertura (ms):              p50 ${cov.p50.toFixed(0)} · p95 ${cov.p95.toFixed(0)} · máx ${cov.max.toFixed(0)} (${cov.n} mensajes)`,
  );
  if (reports.length > 0) {
    const cov = reports.reduce((n, r) => n + r.coverage.total, 0) / reports.length;
    const complete = reports.filter((r) => r.status === 'complete').length;
    console.log(
      `  Auditorías:                              ${reports.length} · ${complete} completas · cobertura media ${Math.round(cov * 100)} %`,
    );
  }
  console.log(
    `  Excel:                                   ${excelOk ? 'correcto' : 'CON ERRORES'} (${excelDetail})`,
  );
  if (metrics.errors.length) {
    const unique = [...new Set(metrics.errors)].slice(0, 8);
    console.log(`  Errores inesperados (${metrics.errors.length}):`);
    for (const e of unique) console.log(`    - ${e}`);
  }

  const failures: string[] = [];
  if (metrics.disconnects > 0) {
    failures.push(
      metrics.stalls.length
        ? 'hubo desconexiones tras un bloqueo de todo el proceso (suspensión del equipo, antivirus…): repetir la prueba con el equipo despierto'
        : 'hubo desconexiones',
    );
  }
  if (finished < Math.ceil(N * 0.9)) failures.push('menos del 90 % llegó al informe');
  if (cov.p95 > 1000) failures.push('la cobertura tardó más de 1 s');
  if (open.p95 > 500) failures.push('abrir una tarea tardó más de 500 ms');
  if (!excelOk) failures.push('el Excel no es válido');
  if (metrics.errors.length > 0) failures.push('hubo errores inesperados');

  for (const b of bots) b.socket.close();
  teacher.close();
  if (server) {
    await server.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }

  if (failures.length) {
    console.error(`\nPRUEBA NO SUPERADA: ${failures.join('; ')}.`);
    process.exit(1);
  }
  console.log('\nPRUEBA SUPERADA.');
  process.exit(0);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
