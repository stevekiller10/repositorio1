// Prueba de carga y concurrencia: 25 jugadores en la misma sala contra el servidor compilado, en un proceso
// aparte (como en producción). Además de jugar, provoca situaciones difíciles y verifica la integridad al final:
//   - entrada simultánea de los 25 (y un intento 26.º con la sala llena), nombres repetidos;
//   - envíos dobles y pedidos dobles de la misma tarea, una segunda pestaña con el mismo token;
//   - cortes de red con reconexión (también con una tarea abierta), salidas definitivas y un jugador tardío;
//   - pausa y reanudación del facilitador en plena partida, incidentes recurrentes y fin por tiempo;
//   - «Jugar otra vez» al terminar.
// Al final compara lo que vio cada cliente con el servidor y con el Excel (puntos, tareas, cobertura).
//
//   npm run build && npm run load-test                (25 jugadores, partida de 200 s)
//   npm run load-test -- --n 25 --seconds 300 --think 1500-2500
//   npm run load-test -- --url https://servidor --pin XXXX   (servidor ya en marcha: sin métricas de proceso)
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ExcelJS from 'exceljs';
import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import type {
  AckResponse,
  ClientToServerEvents,
  FacilitatorState,
  GameSettings,
  PublicState,
  Report,
  SelfState,
  ServerToClientEvents,
  TaskCard,
  TaskInstancePublic,
  TaskResult,
  Welcome,
} from '@auditas/shared';
import { DEPARTMENT_IDS, INCIDENT_DEPARTMENT, defaultGameSettings } from '@auditas/shared';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = (name: string, fallback: string): string => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1]! : fallback;
};
const N = Number(opt('n', '25'));
const MATCH_SECONDS = Number(opt('seconds', '200'));
const [THINK_MIN, THINK_MAX] = opt('think', '1200-2200').split('-').map(Number) as [number, number];
const EXTERNAL_URL = opt('url', '');
const PIN = opt('pin', 'prueba-de-carga-25');
const PORT = Number(opt('port', '3477'));

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]!;
const pct = (sorted: number[], p: number) =>
  sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))]! : 0;
const stats = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return { n: s.length, p50: pct(s, 50), p95: pct(s, 95), p99: pct(s, 99), max: s.at(-1) ?? 0 };
};

// ---------- Registro de lo que pasa ----------

const lat: Record<string, number[]> = {};
const problems: string[] = [];
const notes: string[] = [];
const problem = (msg: string) => {
  problems.push(msg);
  console.log(`  ✗ ${msg}`);
};
const okLine = (msg: string) => console.log(`  ✓ ${msg}`);

/** Errores que son respuestas correctas del servidor ante la situación (no fallos). */
const EXPECTED = new Set([
  'GAME_PAUSED',
  'GAME_ENDED',
  'INCIDENT_NOT_ACTIVE',
  'INCIDENT_ALREADY_JOINED',
  'ALREADY_SUBMITTED',
  'INSTANCE_NOT_FOUND',
]);
const unexpected: string[] = [];

function call<T>(
  s: Client,
  event: string,
  payload: unknown,
  track = true,
): Promise<AckResponse<T>> {
  const t0 = performance.now();
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      resolve({
        ok: false,
        error: { code: 'INVALID_ACTION', message: `sin respuesta en ${event}` },
      });
    }, 10_000);
    (s as unknown as Socket).emit(event, payload, (res: AckResponse<T>) => {
      clearTimeout(timer);
      if (track) (lat[event] ??= []).push(performance.now() - t0);
      resolve(res);
    });
  });
}

// ---------- Jugador simulado ----------

class Bot {
  socket: Client;
  welcome: Welcome | null = null;
  self: SelfState | null = null;
  state: PublicState | null = null;
  /** Momento local en que llegó el último estado (para comparar relojes entre clientes). */
  stateAt = 0;
  ended = false;
  /** Informe final (llega con game:end; la difusión periódica no lo repite). */
  report: Report | null = null;
  left = false;
  /** Tareas normales terminadas (para comprobar que no se repiten). */
  doneTasks: string[] = [];
  doneByDept: Record<string, number> = Object.fromEntries(DEPARTMENT_IDS.map((d) => [d, 0]));
  /** Puntos que el cliente sabe que ganó (resultados + incidentes resueltos en los que participó). */
  expectedPoints = 0;
  answeredEvidences = 0;
  incidentTasks = 0;
  joinedIncidents = new Set<number>();
  /** Incidentes resueltos (el aviso puede llegar antes que la respuesta de la entrega que lo resolvió). */
  succeeded = new Set<number>();
  /** Mensajes enviados que aún esperan respuesta. */
  inflight = 0;
  /** Tarea abierta en este momento (para saber si se fue con una a medias). */
  current: TaskInstancePublic | null = null;
  leftWithOpenTask = false;
  activeIncident: number | null = null;
  incidentsSeen = new Set<number>();
  disconnections = 0;
  reconnections = 0;
  private gate: Promise<void> = Promise.resolve();
  gateClosed = false;
  phase = 'inicio';
  private openGate: () => void = () => {
    this.gateClosed = false;
  };
  private paused = false;

  constructor(
    readonly url: string,
    readonly name: string,
  ) {
    this.socket = this.makeSocket();
  }

  private makeSocket(): Client {
    const s: Client = io(this.url, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: true,
      reconnectionDelay: 500,
      reconnectionDelayMax: 2000,
    });
    s.on('state:update', (st) => {
      this.state = st;
      this.stateAt = Date.now();
      this.paused = st.state === 'PAUSED';
      if (st.incident) this.incidentsSeen.add(st.incident.id);
      if (st.state === 'ENDED') this.ended = true;
    });
    s.on('player:self', (me) => (this.self = me));
    s.on('incident:start', (p) => {
      this.activeIncident = p.id;
      this.incidentsSeen.add(p.id);
    });
    s.on('incident:end', ({ id, success }) => {
      if (success) {
        this.succeeded.add(id);
        if (this.joinedIncidents.has(id)) this.expectedPoints += INCIDENT_POINTS;
      }
      if (this.activeIncident === id) this.activeIncident = null;
    });
    s.on('game:end', (r) => {
      this.ended = true;
      this.report = r;
    });
    s.on('disconnect', (reason) => {
      if (this.left) return;
      this.disconnections++;
      this.gateClosed = true;
      this.gate = new Promise<void>(
        (r) =>
          (this.openGate = () => {
            this.gateClosed = false;
            r();
          }),
      );
      if (reason === 'io server disconnect') {
        // El servidor la cerró (otra pestaña con el mismo token): esta conexión ya no se usa.
        return;
      }
    });
    s.io.on('reconnect', () => void this.rejoin());
    return s;
  }

  async connect(): Promise<void> {
    if (this.socket.connected) return;
    await new Promise<void>((resolve, reject) => {
      this.socket.once('connect', () => resolve());
      this.socket.once('connect_error', reject);
    });
  }

  async join(): Promise<AckResponse<Welcome>> {
    const res = await call<Welcome>(this.socket, 'player:join', { name: this.name });
    if (res.ok) {
      this.welcome = res.data;
      this.self = res.data.self;
    }
    return res;
  }

  private async rejoin(): Promise<void> {
    if (!this.welcome || this.left) return;
    const res = await call<Welcome>(this.socket, 'player:rejoin', { token: this.welcome.token });
    if (res.ok) {
      this.reconnections++;
      this.self = res.data.self;
      this.pendingInstance = res.data.instance;
    } else unexpected.push(`${this.name} rejoin: ${res.error.code}`);
    this.openGate();
  }

  /** Tarea que el servidor devolvió al reconectar (si había una abierta). */
  pendingInstance: TaskInstancePublic | null = null;

  async send<T>(event: string, payload: unknown): Promise<AckResponse<T>> {
    await this.gate;
    this.inflight++;
    const res = await call<T>(this.socket, event, payload).finally(() => this.inflight--);
    if (!res.ok && !this.left && !EXPECTED.has(res.error.code)) {
      unexpected.push(`${this.name} ${event}: ${res.error.code} ${res.error.message}`);
    }
    return res;
  }

  /** Espera a que no haya mensajes en vuelo (un corte en ese instante perdería la respuesta). */
  async idle(): Promise<void> {
    while (this.inflight > 0) await sleep(20);
  }

  /** Corte de red: se cierra el transporte sin despedirse y socket.io reconecta solo. */
  async dropNetwork(): Promise<void> {
    if (this.left || this.ended) return;
    await this.idle();
    (this.socket.io as unknown as { engine?: { close: () => void } }).engine?.close();
  }

  /** Segunda pestaña con el mismo token: el servidor debe cerrar la primera y seguir con esta. */
  async secondTab(): Promise<boolean> {
    if (!this.welcome) return false;
    await this.idle();
    const old = this.socket;
    old.io.opts.reconnection = false;
    old.removeAllListeners();
    this.gateClosed = true;
    this.gate = new Promise<void>(
      (r) =>
        (this.openGate = () => {
          this.gateClosed = false;
          r();
        }),
    );
    const fresh = this.makeSocket();
    await new Promise<void>((r) => fresh.once('connect', () => r()));
    const res = await call<Welcome>(fresh, 'player:rejoin', { token: this.welcome.token });
    this.socket = fresh;
    old.close();
    this.openGate();
    return res.ok && res.data.playerId === this.welcome.playerId;
  }

  leaveForever(): void {
    if (this.left) return;
    this.leftWithOpenTask = this.current?.kind === 'task';
    this.left = true;
    this.socket.io.opts.reconnection = false;
    this.socket.close();
  }

  answersFor(inst: TaskInstancePublic) {
    const cats = inst.categories ?? ['conformidad', 'no_conformidad', 'no_aplica'];
    const subset = (ids: string[]) => {
      const chosen = ids.filter(() => Math.random() < 0.4);
      return (chosen.length ? chosen : ids.slice(0, 1)).join(',');
    };
    return inst.evidences.map((e) => {
      let given: string;
      switch (inst.template) {
        case 'recognize':
          given = pick(e.options ?? ['']);
          break;
        case 'matrix':
          given = (e.rows ?? []).map((r) => `${r.id}:${pick(e.options ?? [''])}`).join(';');
          break;
        case 'table_review':
          given = subset((e.table?.rows ?? []).map((r) => r.id));
          break;
        case 'hotspots':
          given = subset((e.spots ?? []).map((s) => s.id));
          break;
        case 'sequence':
          given = (e.steps ?? []).map((s) => s.id).join('>');
          break;
        default:
          given = pick(cats);
      }
      return { evidenceId: e.id, given };
    });
  }

  async practice(): Promise<void> {
    const req = await this.send<TaskInstancePublic>('practice:request', {});
    if (!req.ok) return;
    await sleep(rand(300, 900));
    await this.send<TaskResult>('practice:submit', {
      instanceId: req.data.instanceId,
      answers: this.answersFor(req.data),
    });
  }

  /** Registra un resultado aceptado por el servidor. */
  private record(inst: TaskInstancePublic, r: TaskResult): void {
    this.expectedPoints += r.points;
    this.answeredEvidences += r.items.length;
    if (r.kind === 'incident') {
      this.incidentTasks++;
      const id = this.activeIncidentFor;
      if (r.incident?.joined && id !== null && !this.joinedIncidents.has(id)) {
        this.joinedIncidents.add(id);
        if (this.succeeded.has(id)) this.expectedPoints += INCIDENT_POINTS;
      }
    } else {
      this.doneTasks.push(inst.taskId);
      this.doneByDept[inst.department] = (this.doneByDept[inst.department] ?? 0) + 1;
    }
  }

  private activeIncidentFor: number | null = null;
  /** Probar una vez el envío doble y el pedido doble. */
  doubleSubmitPending = true;
  doubleRequestPending = true;

  async submit(inst: TaskInstancePublic): Promise<void> {
    const payload = { instanceId: inst.instanceId, answers: this.answersFor(inst) };
    if (this.doubleSubmitPending) {
      // Doble clic en «Entregar»: deben llegar las dos y solo una puede contar.
      this.doubleSubmitPending = false;
      const [a, b] = await Promise.all([
        this.send<TaskResult>('task:submit', payload),
        this.send<TaskResult>('task:submit', payload),
      ]);
      const oks = [a, b].filter((x) => x.ok);
      if (oks.length !== 1) problem(`${this.name}: el envío doble dio ${oks.length} aceptados`);
      const other = [a, b].find((x) => !x.ok);
      if (other && !other.ok && other.error.code !== 'ALREADY_SUBMITTED') {
        problem(`${this.name}: el segundo envío respondió ${other.error.code}`);
      }
      const good = oks[0];
      if (good?.ok) this.record(inst, good.data);
      this.current = null;
      return;
    }
    for (;;) {
      this.phase = 'entregar';
      const res = await this.send<TaskResult>('task:submit', payload);
      if (res.ok) this.record(inst, res.data);
      // En pausa la tarea sigue abierta: se entrega al reanudar, como haría la persona.
      if (!res.ok && res.error.code === 'GAME_PAUSED' && !this.left) {
        while (this.paused && !this.ended) await sleep(200);
        if (!this.ended) continue;
      }
      break;
    }
    this.current = null;
  }

  async playLoop(): Promise<void> {
    while (!this.ended && !this.left) {
      this.phase = 'bucle';
      if (this.paused) {
        this.phase = 'pausa';
        await sleep(300);
        continue;
      }
      // Si al reconectar había una tarea abierta, se termina esa primero.
      if (this.pendingInstance) {
        const inst = this.pendingInstance;
        this.pendingInstance = null;
        this.current = inst;
        this.activeIncidentFor = inst.kind === 'incident' ? this.activeIncident : null;
        await sleep(rand(200, 600));
        await this.submit(inst);
        continue;
      }
      const dept =
        this.activeIncident !== null && !this.joinedIncidents.has(this.activeIncident)
          ? INCIDENT_DEPARTMENT
          : pick(DEPARTMENT_IDS);
      this.phase = 'entrar';
      const enter = await this.send<TaskCard[]>('dept:enter', { department: dept });
      if (!enter.ok) {
        this.phase = 'entrar-error:' + enter.error.code;
        await sleep(400);
        continue;
      }
      const incident = enter.data.find((c) => c.isIncident);
      const pending = enter.data.filter((c) => c.status === 'available' && !c.isIncident);
      const card = incident ?? (pending.length ? pick(pending) : undefined);
      if (!card) {
        this.phase = 'sin-tareas';
        await sleep(400);
        continue;
      }
      if (!card.isIncident && this.doneTasks.includes(card.taskId)) {
        problem(`${this.name}: el servidor ofreció como disponible una tarea ya hecha`);
      }
      this.activeIncidentFor = card.isIncident ? this.activeIncident : null;
      let req: AckResponse<TaskInstancePublic>;
      if (this.doubleRequestPending && !card.isIncident) {
        // Doble clic en «Hacer»: las dos respuestas deben ser la misma tarea abierta.
        this.doubleRequestPending = false;
        const [a, b] = await Promise.all([
          this.send<TaskInstancePublic>('task:request', { taskId: card.taskId }),
          this.send<TaskInstancePublic>('task:request', { taskId: card.taskId }),
        ]);
        if (a.ok && b.ok && a.data.instanceId !== b.data.instanceId) {
          problem(`${this.name}: el pedido doble abrió dos tareas distintas`);
        }
        req = a;
      } else {
        req = await this.send<TaskInstancePublic>('task:request', { taskId: card.taskId });
      }
      if (!req.ok) {
        await sleep(300);
        continue;
      }
      this.current = req.data;
      this.phase = 'pensar';
      await sleep(req.data.evidences.length * rand(THINK_MIN, THINK_MAX));
      if (this.ended || this.left) break;
      // Si hubo un corte mientras pensaba, la tarea abierta vuelve con el rejoin: se entrega esa.
      if (this.pendingInstance) continue;
      await this.submit(req.data);
      await sleep(rand(150, 500));
    }
  }
}

const INCIDENT_POINTS = 150;

// ---------- Servidor en un proceso aparte ----------

async function startChild(
  dataDir: string,
): Promise<{ child: ChildProcess; url: string; log: string[] }> {
  const entry = path.join(root, 'server', 'dist', 'index.js');
  if (!fs.existsSync(entry)) throw new Error('Falta server/dist: ejecuta antes "npm run build".');
  const log: string[] = [];
  const nodeArgs = [
    ...(process.env.LT_TRACE_GC ? ['--trace-gc'] : []),
    ...(process.env.LT_CPU_PROF ? ['--cpu-prof', `--cpu-prof-dir=${process.env.LT_CPU_PROF}`] : []),
  ];
  // Con LT_PROF_WRAP (script que perfila con el inspector) se mide dónde gasta CPU el servidor.
  const args = process.env.LT_PROF_WRAP ? [process.env.LT_PROF_WRAP] : [...nodeArgs, entry];
  const child = spawn(process.execPath, args, {
    env: {
      ...process.env,
      PORT: String(PORT),
      FACILITATOR_PIN: PIN,
      DATA_DIR: dataDir,
      RESTORE_SESSION: '0',
      MAX_PLAYERS: String(N),
      ENTRY_URL: pathToFileURL(entry).href,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout!.on('data', (d: Buffer) => log.push(...d.toString().split('\n')));
  child.stderr!.on('data', (d: Buffer) =>
    log.push(
      ...d
        .toString()
        .split('\n')
        .map((l) => `[err] ${l}`),
    ),
  );
  const url = `http://localhost:${PORT}`;
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${url}/api/health`);
      if (r.ok) return { child, url, log };
    } catch {
      /* aún arrancando */
    }
    await sleep(250);
  }
  throw new Error(`El servidor no arrancó:\n${log.join('\n')}`);
}

interface Metric {
  t: number;
  rssMb: number;
  heapUsedMb: number;
  cpuPct: number;
  eventLoopMs: { p50: number; p99: number; max: number };
  sockets: number;
  stateBytes: number;
  state: string;
}

// ---------- Prueba ----------

async function main(): Promise<void> {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'auditas-carga-'));
  let child: ChildProcess | null = null;
  let serverLog: string[] = [];
  let url = EXTERNAL_URL;
  if (!url) {
    const started = await startChild(dataDir);
    child = started.child;
    url = started.url;
    serverLog = started.log;
  }
  let crashed = false;
  child?.on('exit', (code) => {
    if (code !== null && code !== 0) crashed = true;
  });
  console.log(`Prueba de carga y concurrencia: ${N} jugadores en una sala · ${url}`);

  const metrics: Metric[] = [];
  const t0 = Date.now();
  const sampler = setInterval(() => {
    void fetch(`${url}/api/metrics`, { headers: { 'x-facilitator-pin': PIN } })
      .then((r) => (r.ok ? (r.json() as Promise<Omit<Metric, 't'>>) : null))
      .then((m) => m && metrics.push({ ...m, t: Math.round((Date.now() - t0) / 1000) }))
      .catch(() => undefined);
  }, 2000);

  // Facilitador
  const fac: Client = io(url, { transports: ['websocket'], forceNew: true });
  let facState: FacilitatorState | null = null;
  fac.on('facilitator:state', (s) => (facState = s));
  await new Promise<void>((r) => fac.once('connect', () => r()));
  const auth = await call(fac, 'facilitator:auth', { pin: PIN }, false);
  if (!auth.ok) throw new Error(`PIN rechazado: ${auth.error.message}`);
  // Si es un servidor ya en marcha, se empieza de cero.
  await call(fac, 'facilitator:action', { action: 'reset' }, false);

  // Partida corta pero con incidentes recurrentes (cada minuto) y meta alta para que dure.
  const settings: GameSettings = defaultGameSettings();
  settings.matchSeconds = MATCH_SECONDS;
  settings.maxPlayers = N;
  settings.tasksPerPlayer = 20;
  settings.incidents = { everySec: 60, windowSec: 30, playersNeeded: 3, points: INCIDENT_POINTS };
  const set = await call(fac, 'facilitator:settings', settings, false);
  if (!set.ok) throw new Error(`No se aplicó la configuración: ${set.error.message}`);

  console.log('\n1. Conexiones simultáneas');
  // Dos personas con el mismo nombre: el servidor debe distinguirlas.
  const names = Array.from({ length: N }, (_, i) =>
    i < 2 ? 'María López' : `Jugador ${String(i + 1).padStart(2, '0')}`,
  );
  const bots = names.map((n) => new Bot(url, n));
  const tc = performance.now();
  await Promise.all(bots.map((b) => b.connect()));
  const joins = await Promise.all(bots.map((b) => b.join()));
  const joinMs = performance.now() - tc;
  const joined = joins.filter((j) => j.ok).length;
  if (joined === N) okLine(`${N} de ${N} entraron a la vez en ${joinMs.toFixed(0)} ms`);
  else
    problem(
      `solo entraron ${joined} de ${N}: ${joins
        .filter((j) => !j.ok)
        .map((j) => !j.ok && j.error.code)
        .join(', ')}`,
    );
  const uniqueNames = new Set(bots.map((b) => b.self?.name));
  if (uniqueNames.size === N)
    okLine(
      `nombres únicos (los dos «María López» quedaron como «${bots[0]!.self?.name}» y «${bots[1]!.self?.name}»)`,
    );
  else problem('hay nombres repetidos en la sala');
  // Con la sala llena, un 26.º debe recibir ROOM_FULL sin afectar a los demás.
  const extra = new Bot(url, 'Sobrante');
  await extra.connect();
  const full = await extra.join();
  if (!full.ok && full.error.code === 'ROOM_FULL') okLine('el jugador 26 recibe «sala llena»');
  else problem(`el jugador 26 no fue rechazado (${full.ok ? 'entró' : full.error.code})`);
  extra.leaveForever();
  await sleep(1500);
  const lobbyFac = facState as FacilitatorState | null;
  if (lobbyFac?.stats.connected === N) okLine(`el facilitador ve ${N} conectados`);
  else problem(`el facilitador ve ${lobbyFac?.stats.connected ?? '?'} conectados en lugar de ${N}`);

  console.log('\n2. Tutorial y práctica en paralelo');
  await call(fac, 'facilitator:action', { action: 'tutorial' }, false);
  await sleep(300);
  await Promise.all(bots.map((b) => b.practice()));
  await sleep(1300);
  const ready = (facState as FacilitatorState | null)?.stats.ready ?? 0;
  if (ready === N) okLine(`${N} listos tras la práctica`);
  else problem(`solo ${ready} de ${N} quedaron listos`);

  console.log('\n3. Partida con caos controlado');
  const start = await call(fac, 'facilitator:action', { action: 'start' }, false);
  if (!start.ok) throw new Error(`No se pudo iniciar: ${start.error.message}`);
  const startedAt = Date.now();
  const at = (sec: number) => sleep(Math.max(0, startedAt + sec * 1000 - Date.now()));
  const loops = bots.map((b) => b.playLoop());

  // Cortes de red: 8 jugadores pierden la conexión unos segundos (algunos con una tarea abierta).
  const chaos = (async () => {
    const shuffled = [...bots].sort(() => Math.random() - 0.5);
    const droppers = shuffled.slice(0, 8);
    const leavers = shuffled.slice(8, 11);
    const twoTabs = shuffled.slice(11, 13);
    for (const [i, b] of droppers.entries()) {
      await at(15 + i * 9);
      await b.dropNetwork();
    }
    await at(50);
    let tabsOk = 0;
    for (const b of twoTabs) if (await b.secondTab()) tabsOk++;
    if (tabsOk === twoTabs.length)
      okLine('segunda pestaña con el mismo token: el jugador sigue siendo uno solo');
    else problem('la segunda pestaña no recuperó al mismo jugador');
    await at(Math.min(MATCH_SECONDS * 0.4, 80));
    // Dos se van entre tareas y uno a mitad de una tarea (salida inesperada).
    for (const [i, b] of leavers.entries()) {
      if (i < 2) while (b.current && !b.ended) await sleep(50);
      else while (!b.current && !b.ended) await sleep(50);
      b.leaveForever();
    }
    okLine(
      `${leavers.length} jugadores se fueron sin volver hacia los ${Math.round(Math.min(MATCH_SECONDS * 0.4, 80))} s (uno con una tarea a medias)`,
    );
    // Pausa del facilitador en plena partida.
    // Antes de que la partida pueda terminar por cobertura.
    await at(Math.min(MATCH_SECONDS * 0.55, 105));
    const p = await call(fac, 'facilitator:action', { action: 'pause' }, false);
    await sleep(1500);
    const pausedSeen = bots.filter((b) => !b.left && b.state?.state === 'PAUSED').length;
    const remA = bots.filter((b) => !b.left).map((b) => b.state?.remainingMs ?? 0);
    await sleep(4000);
    const remB = bots.filter((b) => !b.left).map((b) => b.state?.remainingMs ?? 0);
    const frozen = remA.every((r, i) => Math.abs(r - (remB[i] ?? 0)) < 1100);
    const r = await call(fac, 'facilitator:action', { action: 'resume' }, false);
    if (p.ok && r.ok && pausedSeen === bots.filter((b) => !b.left).length && frozen) {
      okLine(`pausa de 5 s: ${pausedSeen} jugadores la vieron y el reloj se detuvo`);
    } else
      problem(
        `la pausa no se sincronizó (vieron la pausa ${pausedSeen}, reloj detenido: ${frozen})`,
      );
  })();

  // Un jugador que llega tarde.
  const late = new Bot(url, 'Llega tarde');
  const lateJoin = (async () => {
    await at(MATCH_SECONDS * 0.3);
    await late.connect();
    // La sala está llena con los 25: debe ser rechazado igual que el 26.º.
    const res = await late.join();
    if (!res.ok && res.error.code === 'ROOM_FULL')
      okLine('un jugador tardío con la sala llena recibe «sala llena»');
    else problem(`el jugador tardío no fue rechazado (${res.ok ? 'entró' : res.error.code})`);
    late.leaveForever();
  })();

  // Sincronización: cada 10 s se compara lo que ven los clientes conectados.
  const syncSamples: { cov: number; rem: number }[] = [];
  const syncCheck = setInterval(() => {
    const live = bots.filter((b) => !b.left && b.state && b.state.state === 'PLAYING');
    if (live.length < 2) return;
    const now = Date.now();
    const rems = live.map((b) => b.state!.remainingMs - (now - b.stateAt));
    const covs = live.map((b) => b.state!.coverage.total);
    syncSamples.push({
      cov: Math.max(...covs) - Math.min(...covs),
      rem: Math.max(...rems) - Math.min(...rems),
    });
  }, 10_000);

  const progress = setInterval(() => {
    const s = Math.round((Date.now() - startedAt) / 1000);
    const tasks = bots.reduce((n, b) => n + b.doneTasks.length, 0);
    const m = metrics.at(-1);
    const by = (f: (b: Bot) => string) => {
      const m = new Map<string, number>();
      for (const b of bots) m.set(f(b), (m.get(f(b)) ?? 0) + 1);
      return [...m].map(([k, v]) => `${k}:${v}`).join(' ');
    };
    if (s > MATCH_SECONDS)
      console.log(
        `   estados: ${by((b) => (b.left ? 'se fue' : b.ended ? 'fin' : (b.state?.state ?? '?') + (b.gateClosed ? '/sin-red' : '') + '/' + b.phase))}`,
      );
    console.log(
      `   ${s}s · tareas ${tasks} · cortes ${bots.reduce((n, b) => n + b.disconnections, 0)}${m ? ` · RAM ${m.rssMb} MB · CPU ${m.cpuPct}% · bucle p99 ${m.eventLoopMs.p99} ms` : ''}`,
    );
  }, 30_000);

  await Promise.all([...loops, chaos, lateJoin]);
  clearInterval(progress);
  clearInterval(syncCheck);
  await sleep(2500);

  console.log('\n4. Integridad de los datos');
  const finalFac = facState as FacilitatorState | null;
  const reference = bots.find((b) => !b.left && b.state?.state === 'ENDED')?.state ?? null;
  if (!reference) problem('ningún cliente recibió el estado final');
  const report = bots.find((b) => !b.left && b.report)?.report ?? null;
  if (!report) problem('no llegó el informe final');

  // Todos los que siguen conectados terminan con el mismo estado y el informe.
  const live = bots.filter((b) => !b.left);
  const endedAll = live.filter((b) => b.ended && b.report).length;
  if (endedAll === live.length)
    okLine(`${endedAll} de ${live.length} jugadores conectados recibieron el informe`);
  else problem(`solo ${endedAll} de ${live.length} recibieron el informe`);
  const sameSession = new Set(live.map((b) => b.state?.sessionId)).size === 1;
  const sameCoverage = new Set(live.map((b) => b.state?.coverage.total.toFixed(6))).size === 1;
  if (sameSession && sameCoverage) okLine('todos ven la misma sesión y la misma cobertura final');
  else problem('los clientes terminaron con estados distintos');

  // Puntos y tareas: cliente, panel del facilitador e informe coinciden.
  let pointErrors = 0;
  let taskErrors = 0;
  let repeated = 0;
  for (const b of bots) {
    const id = b.welcome?.playerId;
    const row = finalFac?.players.find((p) => p.id === id);
    const rank = report?.ranking.find((r) => r.playerId === id);
    if (!row || !rank) {
      problem(`${b.name}: no aparece en el panel o en el informe`);
      continue;
    }
    if (new Set(b.doneTasks).size !== b.doneTasks.length) repeated++;
    if (row.points !== b.expectedPoints || rank.points !== b.expectedPoints) {
      pointErrors++;
      if (pointErrors <= 3)
        notes.push(
          `${b.name}: cliente ${b.expectedPoints} · panel ${row.points} · informe ${rank.points}`,
        );
    }
    // Si se fue con una tarea a medias, el servidor la cierra como agotada (0 puntos) y puede contarla.
    const extra = b.leftWithOpenTask ? [0, 1] : [0];
    if (!extra.includes(row.tasks - b.doneTasks.length) || rank.tasks !== row.tasks) taskErrors++;
    if (!b.left && b.self && b.self.points !== row.points) pointErrors++;
  }
  if (pointErrors === 0)
    okLine(
      'puntos idénticos en cliente, panel del facilitador e informe (incluidos los bonos de incidente)',
    );
  else problem(`${pointErrors} diferencias de puntos`);
  if (taskErrors === 0) okLine('tareas por jugador idénticas en cliente, panel e informe');
  else problem(`${taskErrors} jugadores con tareas distintas entre cliente y servidor`);
  if (repeated === 0) okLine('ningún jugador hizo dos veces la misma tarea');
  else problem(`${repeated} jugadores repitieron una tarea`);

  // Cobertura: lo completado por departamento es la suma de lo que hizo cada jugador.
  if (reference) {
    const slack = bots.filter((b) => b.leftWithOpenTask).length;
    const sumCompleted = DEPARTMENT_IDS.reduce((n, d) => n + reference.completed[d], 0);
    const mismatch = DEPARTMENT_IDS.filter(
      (d) => reference.completed[d] < bots.reduce((n, b) => n + (b.doneByDept[d] ?? 0), 0),
    );
    const sumCounts = Object.values(reference.taskCounts).reduce((a, b) => a + b, 0);
    const sumTasks = bots.reduce((n, b) => n + b.doneTasks.length, 0);
    const serverTasks = (finalFac?.players ?? []).reduce((n, p) => n + p.tasks, 0);
    if (
      mismatch.length === 0 &&
      sumCounts === sumCompleted &&
      sumCounts === serverTasks &&
      sumCounts - sumTasks >= 0 &&
      sumCounts - sumTasks <= slack
    ) {
      okLine(
        `cobertura coherente: ${sumTasks} tareas repartidas por departamento sin pérdidas ni duplicados`,
      );
    } else
      problem(
        `cobertura incoherente en ${mismatch.join(', ') || 'taskCounts'} (${sumCounts} frente a ${sumTasks})`,
      );
  }

  // Excel: una fila de detalle por evidencia respondida, y el ranking con los mismos puntos.
  try {
    const res = await fetch(`${url}/api/export?scope=all`, {
      headers: { 'x-facilitator-pin': PIN },
    });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(await res.arrayBuffer()) as never);
    const detail = (wb.getWorksheet('Detalle')?.rowCount ?? 1) - 1;
    const expected = bots.reduce((n, b) => n + b.answeredEvidences, 0);
    const rankingRows = (wb.getWorksheet('Ranking')?.rowCount ?? 1) - 1;
    const maxExtra = bots.filter((b) => b.leftWithOpenTask).length * 5;
    if (detail >= expected && detail - expected <= maxExtra && rankingRows === N)
      okLine(
        `Excel: ${rankingRows} jugadores y ${detail} filas de detalle (una por evidencia respondida)`,
      );
    else
      problem(
        `Excel: ${rankingRows} jugadores y ${detail} filas de detalle (se esperaban ${N} y ${expected})`,
      );
  } catch (err) {
    problem(`no se pudo leer el Excel: ${String(err)}`);
  }

  console.log('\n5. Desconexiones y reconexiones');
  const drops = bots.reduce((n, b) => n + b.disconnections, 0);
  const recs = bots.reduce((n, b) => n + b.reconnections, 0);
  okLine(`${drops} cortes provocados, ${recs} reconexiones con el token`);
  const stuck = bots.filter((b) => !b.left && b.disconnections > 0 && !b.ended).length;
  if (stuck === 0) okLine('todos los que se cortaron volvieron y terminaron la partida');
  else problem(`${stuck} jugadores no volvieron tras el corte`);
  const offline = finalFac?.players.filter((p) => !p.connected).length ?? -1;
  if (offline === 3) okLine('el panel marca como desconectados solo a los 3 que se fueron');
  else problem(`el panel marca ${offline} desconectados (se esperaban 3)`);

  console.log('\n6. Incidentes');
  // Los incidentes que llegaron a empezar dependen de cuánto duró la partida (puede terminar antes por cobertura).
  const started = report?.incidents.filter((i) => i.started).length ?? 0;
  const lastedSec = report && report.startedAt ? (report.endedAt - report.startedAt) / 1000 : 0;
  const allSaw = live.every((b) => b.incidentsSeen.size === started);
  const resolved = report?.incidents.filter((i) => i.success).length ?? 0;
  if (started === Math.floor(lastedSec / 60) && started > 0 && allSaw) {
    okLine(
      `${started} incidentes en ${Math.round(lastedSec)} s de partida (uno por minuto); todos los vieron; ${resolved} resueltos`,
    );
  } else problem(`incidentes vistos: ${live.map((b) => b.incidentsSeen.size).join(',')}`);

  console.log('\n7. Jugar otra vez');
  const again = await call(fac, 'facilitator:action', { action: 'restart' }, false);
  await sleep(2000);
  const fresh = live.filter(
    (b) => b.state?.state === 'PLAYING' && b.state.sessionId !== reference?.sessionId,
  ).length;
  const zero = live.every((b) => (b.self?.points ?? -1) === 0);
  if (again.ok && fresh === live.length && zero)
    okLine(`nueva partida para los ${fresh} conectados, con puntos en cero`);
  else
    problem(
      `«Jugar otra vez» no reinició bien (${fresh} de ${live.length}, puntos en cero: ${zero})`,
    );
  await call(fac, 'facilitator:action', { action: 'end' }, false);

  // ---------- Rendimiento ----------
  clearInterval(sampler);
  console.log('\n8. Rendimiento');
  for (const ev of [
    'player:join',
    'practice:submit',
    'dept:enter',
    'task:request',
    'task:submit',
    'player:rejoin',
  ]) {
    const s = stats(lat[ev] ?? []);
    console.log(
      `   ${ev.padEnd(16)} n=${String(s.n).padStart(4)} · p50 ${s.p50.toFixed(0)} ms · p95 ${s.p95.toFixed(0)} ms · p99 ${s.p99.toFixed(0)} ms · máx ${s.max.toFixed(0)} ms`,
    );
  }
  const sub = stats(lat['task:submit'] ?? []);
  const reqS = stats(lat['task:request'] ?? []);
  if (reqS.p95 > 500 || sub.p95 > 500)
    problem(
      `respuestas lentas (pedir p95 ${reqS.p95.toFixed(0)} ms, entregar p95 ${sub.p95.toFixed(0)} ms)`,
    );
  const sync = {
    cov: Math.max(0, ...syncSamples.map((s) => s.cov)),
    rem: Math.max(0, ...syncSamples.map((s) => s.rem)),
  };
  console.log(
    `   sincronía: diferencia máxima de reloj entre clientes ${Math.round(sync.rem)} ms; de cobertura ${(sync.cov * 100).toFixed(1)} puntos`,
  );
  if (sync.rem > 1500)
    problem(`relojes desincronizados entre clientes (${Math.round(sync.rem)} ms)`);
  if (metrics.length) {
    const m = (f: (x: Metric) => number) => stats(metrics.map(f));
    const rss = m((x) => x.rssMb);
    const heap = m((x) => x.heapUsedMb);
    const cpu = m((x) => x.cpuPct);
    const loop = m((x) => x.eventLoopMs.p99);
    const loopMax = m((x) => x.eventLoopMs.max);
    const bytes = m((x) => x.stateBytes);
    console.log(
      `   memoria: RSS ${metrics[0]!.rssMb} → ${metrics.at(-1)!.rssMb} MB (máx ${rss.max}); heap máx ${heap.max} MB`,
    );
    console.log(`   CPU del servidor: p50 ${cpu.p50}% · máx ${cpu.max}%`);
    console.log(
      `   bucle de eventos: p99 típico ${loop.p50} ms · peor p99 ${loop.max} ms · peor bloqueo ${loopMax.max} ms`,
    );
    console.log(
      `   estado difundido cada segundo: ${bytes.p50} B típico · máx ${bytes.max} B por cliente`,
    );
    for (const x of metrics.filter((x) => x.eventLoopMs.max > 100)) {
      notes.push(`bloqueo de ${x.eventLoopMs.max} ms hacia los ${x.t} s (estado ${x.state})`);
    }
    const playing = metrics.filter((x) => x.state === 'PLAYING' || x.state === 'PAUSED');
    const playMax = Math.max(0, ...playing.map((x) => x.eventLoopMs.max));
    console.log(`   peor bloqueo durante el juego: ${playMax} ms`);
    if (loopMax.max > 200) problem(`el bucle de eventos se bloqueó ${loopMax.max} ms`);
    if (rss.max > 400) problem(`memoria alta (${rss.max} MB)`);
  }

  console.log('\n9. Estabilidad');
  const serverErrors = serverLog.filter(
    (l) => /Error|error|\[err\]/.test(l) && l.trim() && !/^\[err\]\s*$/.test(l),
  );
  if (child && !crashed && child.exitCode === null)
    okLine('el servidor siguió en marcha toda la prueba');
  else if (child) problem('el servidor se cerró durante la prueba');
  if (serverErrors.length === 0) okLine('el servidor no registró errores');
  else {
    problem(`el servidor registró ${serverErrors.length} errores`);
    for (const l of serverErrors.slice(0, 5)) notes.push(`servidor: ${l.slice(0, 200)}`);
  }
  const uniqueUnexpected = [...new Set(unexpected)];
  if (unexpected.length === 0) okLine('ninguna respuesta de error inesperada');
  else {
    problem(`${unexpected.length} respuestas de error inesperadas`);
    for (const u of uniqueUnexpected.slice(0, 6)) notes.push(u);
  }

  for (const b of bots) b.leaveForever();
  fac.close();
  if (process.env.LT_SERVER_LOG) fs.writeFileSync(process.env.LT_SERVER_LOG, serverLog.join('\n'));
  child?.kill();
  fs.rmSync(dataDir, { recursive: true, force: true });

  if (notes.length) {
    console.log('\nDetalles:');
    for (const n of notes) console.log(`   - ${n}`);
  }
  if (problems.length) {
    console.error(`\nPRUEBA NO SUPERADA (${problems.length} problemas).`);
    process.exit(1);
  }
  console.log(
    '\nPRUEBA SUPERADA: 25 jugadores simultáneos con estabilidad, sincronía e integridad.',
  );
  process.exit(0);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
