import { create } from 'zustand';
import type {
  Answer,
  AssessResult,
  Catalog,
  DepartmentId,
  FacilitatorAction,
  FacilitatorState,
  GameSettings,
  PublicState,
  RecordOpened,
  Report,
  SelfState,
  TaskCard,
  TaskInstancePublic,
  TaskResult,
  Welcome,
} from '@auditas/shared';
import { LEVEL_UP_TOAST_MS } from '@auditas/shared';
import { sfx } from '../audio/sfx';
import { errorText, es } from '../i18n/es';
import { closeGate, getSocket, releaseGate, request } from '../net/socket';

export type Role = 'player' | 'viewer' | 'facilitator';
export type View = 'map' | 'tasks' | 'task' | 'result';
export type Tone = 'info' | 'ok' | 'bad' | 'amber';

export interface Toast {
  id: number;
  text: string;
  tone: Tone;
}

const TOKEN_KEY = 'auditas.token';
const PIN_KEY = 'auditas.pin';

const storage = {
  get: (k: string, s: Storage = localStorage): string | null => {
    try {
      return s.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string, s: Storage = localStorage) => {
    try {
      s.setItem(k, v);
    } catch {
      /* sin almacenamiento */
    }
  },
  del: (k: string, s: Storage = localStorage) => {
    try {
      s.removeItem(k);
    } catch {
      /* sin almacenamiento */
    }
  },
};

/** Lo que el jugador entrega de cada caso: su decisión y el hallazgo que redactó. */
export interface SubmittedCase {
  evidenceId: string;
  given: Answer | null;
  note: string;
}

interface GameStore {
  role: Role | null;
  conn: 'connecting' | 'online' | 'offline';
  kicked: boolean;
  catalog: Catalog | null;
  state: PublicState | null;
  stateAt: number;
  self: SelfState | null;
  instance: TaskInstancePublic | null;
  instanceAt: number;
  result: TaskResult | null;
  /** Registros ya abiertos de la tarea actual, por caso. */
  opened: Record<string, RecordOpened[]>;
  /** Autoevaluación de la tarea del resultado: enviada o no. */
  assess: AssessResult | null;
  view: View;
  listDept: DepartmentId | null;
  cards: TaskCard[];
  report: Report | null;
  facilitator: FacilitatorState | null;
  facAuthed: boolean;
  tutorialStep: number;
  busy: boolean;
  formError: string | null;
  toasts: Toast[];
  levelUpUntil: number;
  levelUpName: string | null;

  init: (role: Role) => void;
  join: (name: string) => Promise<void>;
  setTutorialStep: (n: number) => void;
  startPractice: () => Promise<void>;
  /** true si ya no hay nada que reintentar; false si conviene volver a enviar. */
  submitPractice: (answers: SubmittedCase[]) => Promise<boolean>;
  enterDepartment: (dept: DepartmentId) => Promise<void>;
  requestTask: (taskId: string) => Promise<void>;
  submitTask: (answers: SubmittedCase[]) => Promise<boolean>;
  /** Solicita un registro del caso (hay un máximo de consultas por caso). */
  inspectRecord: (evidenceId: string, recordId: string) => Promise<void>;
  /** Envía los criterios que el jugador marcó como cumplidos. */
  assessTask: (met: { evidenceId: string; criteria: string[] }[]) => Promise<boolean>;
  startAudit: () => Promise<void>;
  resumeAudit: () => Promise<void>;
  endAudit: () => Promise<void>;
  /** Olvida la auditoría terminada y vuelve a la pantalla de entrada. */
  newAudit: () => void;
  closeResult: () => void;
  backToMap: () => void;
  facilitatorLogin: (pin: string) => Promise<void>;
  facilitatorAction: (action: FacilitatorAction) => Promise<boolean>;
  facilitatorSettings: (settings: GameSettings) => Promise<boolean>;
  pushToast: (text: string, tone?: Tone) => void;
}

/** Errores tras los cuales reintentar el envío no tiene sentido: la tarea ya no está abierta. */
const FINAL_SUBMIT_ERRORS = [
  'ALREADY_SUBMITTED',
  'INSTANCE_NOT_FOUND',
  'INSTANCE_NOT_YOURS',
  'GAME_ENDED',
  'NOT_IN_TUTORIAL',
];

let toastSeq = 1;
let listenersReady = false;
/** Momento en que el cliente vio empezar una pausa (para no perder tiempo de tarea). */
let pausedSince: number | null = null;

export const useGame = create<GameStore>((set, get) => {
  const applyWelcome = (w: Welcome) => {
    storage.set(TOKEN_KEY, w.token);
    set({
      self: w.self,
      catalog: w.catalog,
      instance: w.instance,
      instanceAt: Date.now(),
      view: w.instance && w.instance.kind !== 'practice' ? 'task' : 'map',
      formError: null,
    });
  };

  const syncConnection = async () => {
    const { role } = get();
    if (role === 'player') {
      const token = storage.get(TOKEN_KEY);
      if (!token) return;
      const res = await request<Welcome>('player:rejoin', { token });
      if (res.ok) applyWelcome(res.data);
      else if (res.error.code === 'UNKNOWN_TOKEN') {
        storage.del(TOKEN_KEY);
        set({ self: null, instance: null, result: null });
      }
    } else if (role === 'viewer') {
      const res = await request<{ catalog: Catalog }>('viewer:join', {});
      if (res.ok) set({ catalog: res.data.catalog });
    } else if (role === 'facilitator') {
      const pin = storage.get(PIN_KEY, sessionStorage);
      if (pin) await get().facilitatorLogin(pin);
    }
  };

  const setupListeners = () => {
    if (listenersReady) return;
    listenersReady = true;
    const s = getSocket();

    s.on('connect', () => {
      set({ conn: 'online', kicked: false });
      void syncConnection().finally(releaseGate);
    });
    s.on('disconnect', (reason) => {
      closeGate();
      set({
        conn: 'offline',
        kicked: reason === 'io server disconnect' && get().role === 'player',
      });
    });
    s.on('connect_error', () => set({ conn: 'offline' }));

    s.on('state:update', (state) => {
      const prev = get().state;
      const patch: Partial<GameStore> = { state, stateAt: Date.now() };
      if (state.report) patch.report = state.report;
      // Durante una pausa el reloj de la tarea se detiene: al reanudar se corre el inicio.
      if (state.state === 'PAUSED') {
        pausedSince ??= Date.now();
      } else if (pausedSince !== null) {
        const frozenFor = Date.now() - pausedSince;
        pausedSince = null;
        if (state.state === 'PLAYING') patch.instanceAt = get().instanceAt + frozenFor;
      }
      if (prev && prev.sessionId !== state.sessionId) {
        // Sesión nueva (el facilitador reinició): se limpia lo local.
        Object.assign(patch, {
          instance: null,
          result: null,
          view: 'map' as View,
          report: null,
          tutorialStep: 0,
          cards: [],
          listDept: null,
        });
      }
      set(patch);
    });
    s.on('player:self', (self) => set({ self }));
    s.on('coverage:update', ({ byDept, total }) => {
      const st = get().state;
      if (st) set({ state: { ...st, coverage: { byDept, total } } });
    });
    s.on('task:closed', ({ instanceId }) => {
      const { instance, view } = get();
      if (instance?.instanceId === instanceId) {
        set({ instance: null, view: view === 'task' ? 'map' : view });
      }
    });
    s.on('incident:start', () => {
      sfx('alert');
      get().pushToast(es.map.incidentTitle, 'amber');
    });
    s.on('incident:end', ({ success }) => {
      if (success) sfx('resolved');
      get().pushToast(success ? es.map.incidentOk : es.map.incidentFail, success ? 'ok' : 'info');
    });
    s.on('game:end', (report) => {
      set({ report });
      sfx('podium');
    });
    s.on('facilitator:state', (facilitator) => set({ facilitator }));
    s.on('audit:cleared', () => {
      // El docente borró los resultados: esta auditoría ya no existe.
      storage.del(TOKEN_KEY);
      pausedSince = null;
      set({
        self: null,
        state: null,
        instance: null,
        result: null,
        report: null,
        opened: {},
        assess: null,
        cards: [],
        listDept: null,
        view: 'map',
        tutorialStep: 0,
      });
    });
  };

  return {
    role: null,
    conn: 'connecting',
    kicked: false,
    catalog: null,
    state: null,
    stateAt: Date.now(),
    self: null,
    instance: null,
    instanceAt: 0,
    result: null,
    opened: {},
    assess: null,
    view: 'map',
    listDept: null,
    cards: [],
    report: null,
    facilitator: null,
    facAuthed: false,
    tutorialStep: 0,
    busy: false,
    formError: null,
    toasts: [],
    levelUpUntil: 0,
    levelUpName: null,

    init(role) {
      set({ role });
      setupListeners();
      const s = getSocket();
      if (s.connected) {
        set({ conn: 'online' });
        void syncConnection();
      }
    },

    async join(name) {
      if (get().busy) return;
      set({ busy: true, formError: null });
      const res = await request<Welcome>('player:join', { name });
      set({ busy: false });
      if (!res.ok) {
        set({ formError: errorText(res.error.code, res.error.message) });
        return;
      }
      applyWelcome(res.data);
      sfx('click');
    },

    setTutorialStep(n) {
      set({ tutorialStep: n });
    },

    async startPractice() {
      if (get().busy) return;
      set({ busy: true });
      const res = await request<TaskInstancePublic>('practice:request', {});
      set({ busy: false });
      if (!res.ok) return get().pushToast(errorText(res.error.code, res.error.message), 'bad');
      set({ instance: res.data, instanceAt: Date.now(), result: null, opened: {}, assess: null });
    },

    async submitPractice(answers) {
      const { instance } = get();
      if (!instance || get().busy) return false;
      set({ busy: true });
      const res = await request<TaskResult>('practice:submit', {
        instanceId: instance.instanceId,
        answers,
      });
      set({ busy: false });
      if (!res.ok) {
        const code = res.error.code;
        get().pushToast(errorText(code, res.error.message), 'bad');
        if (FINAL_SUBMIT_ERRORS.includes(code)) {
          set({ instance: null });
          return true;
        }
        return false; // red caída o servidor ocupado: se reintenta
      }
      set({ instance: null, result: res.data, assess: null });
      return true;
    },

    async enterDepartment(dept) {
      if (get().busy) return;
      set({ busy: true });
      const res = await request<TaskCard[]>('dept:enter', { department: dept });
      set({ busy: false });
      if (!res.ok) return get().pushToast(errorText(res.error.code, res.error.message), 'bad');
      sfx('step');
      set({ cards: res.data, listDept: dept, view: 'tasks' });
    },

    async requestTask(taskId) {
      if (get().busy) return;
      set({ busy: true });
      const res = await request<TaskInstancePublic>('task:request', { taskId });
      set({ busy: false });
      if (!res.ok) {
        get().pushToast(errorText(res.error.code, res.error.message), 'bad');
        // La lista pudo quedar vieja (p. ej. terminó el incidente): se vuelve a pedir.
        const dept = get().listDept;
        if (dept) {
          const again = await request<TaskCard[]>('dept:enter', { department: dept });
          if (again.ok) set({ cards: again.data });
        }
        return;
      }
      sfx('click');
      set({
        instance: res.data,
        instanceAt: Date.now(),
        view: 'task',
        result: null,
        opened: {},
        assess: null,
      });
    },

    async submitTask(answers) {
      const { instance } = get();
      if (!instance || get().busy) return false;
      set({ busy: true });
      const res = await request<TaskResult>('task:submit', {
        instanceId: instance.instanceId,
        answers,
      });
      set({ busy: false });
      if (!res.ok) {
        const code = res.error.code;
        get().pushToast(errorText(code, res.error.message), 'bad');
        if (FINAL_SUBMIT_ERRORS.includes(code)) {
          set({ instance: null, view: 'map' });
          return true;
        }
        return false; // red caída o servidor ocupado: se reintenta
      }
      const r = res.data;
      set({ instance: null, result: r, view: 'result', assess: null });
      sfx(r.accuracy >= 0.5 ? 'correct' : 'wrong');
      if (r.levelAfter > r.levelBefore) {
        const name = es.levels[r.levelAfter];
        set({ levelUpUntil: Date.now() + LEVEL_UP_TOAST_MS, levelUpName: name });
        setTimeout(() => sfx('levelup'), 500);
      }
      return true;
    },

    async inspectRecord(evidenceId, recordId) {
      const { instance, opened } = get();
      if (!instance) return;
      const res = await request<RecordOpened>('evidence:inspect', {
        instanceId: instance.instanceId,
        evidenceId,
        recordId,
      });
      if (!res.ok) return get().pushToast(errorText(res.error.code, res.error.message), 'bad');
      sfx('click');
      const list = opened[evidenceId] ?? [];
      const rest = list.filter((r) => r.id !== res.data.id);
      // La cuenta de consultas que quedan es la del último registro abierto.
      set({
        opened: {
          ...opened,
          [evidenceId]: [...rest, res.data].map((r) => ({
            ...r,
            queriesLeft: res.data.queriesLeft,
          })),
        },
      });
    },

    async assessTask(met) {
      const { result } = get();
      if (!result) return false;
      // La práctica no suma puntos: la autoevaluación se hace solo para aprender.
      if (result.kind !== 'task') {
        set({ assess: { reasoningPoints: 0, met: 0, total: 0, totalPoints: result.totalPoints } });
        return true;
      }
      set({ busy: true });
      const res = await request<AssessResult>('task:assess', {
        instanceId: result.instanceId,
        met,
      });
      set({ busy: false });
      if (!res.ok) {
        get().pushToast(errorText(res.error.code, res.error.message), 'bad');
        return false;
      }
      sfx('correct');
      set({ assess: res.data });
      return true;
    },

    async startAudit() {
      if (get().busy) return;
      set({ busy: true });
      const res = await request<null>('audit:start', {});
      set({ busy: false });
      if (!res.ok) get().pushToast(errorText(res.error.code, res.error.message), 'bad');
      else sfx('levelup');
    },

    async resumeAudit() {
      const res = await request<null>('audit:resume', {});
      if (!res.ok) get().pushToast(errorText(res.error.code, res.error.message), 'bad');
    },

    newAudit() {
      storage.del(TOKEN_KEY);
      pausedSince = null;
      set({
        self: null,
        state: null,
        instance: null,
        result: null,
        report: null,
        opened: {},
        assess: null,
        cards: [],
        listDept: null,
        view: 'map',
        tutorialStep: 0,
      });
    },

    async endAudit() {
      const res = await request<null>('audit:end', {});
      if (!res.ok) get().pushToast(errorText(res.error.code, res.error.message), 'bad');
    },

    closeResult() {
      set({ result: null, view: 'map', assess: null });
    },

    backToMap() {
      set({ view: 'map' });
    },

    async facilitatorLogin(pin) {
      set({ busy: true, formError: null });
      const res = await request<{ catalog: Catalog }>('facilitator:auth', { pin });
      set({ busy: false });
      if (!res.ok) {
        storage.del(PIN_KEY, sessionStorage);
        set({ facAuthed: false, formError: errorText(res.error.code, res.error.message) });
        return;
      }
      storage.set(PIN_KEY, pin, sessionStorage);
      set({ facAuthed: true, catalog: res.data.catalog, formError: null });
    },

    async facilitatorAction(action) {
      const res = await request<null>('facilitator:action', { action });
      if (!res.ok) {
        get().pushToast(errorText(res.error.code, res.error.message), 'bad');
        return false;
      }
      return true;
    },

    async facilitatorSettings(settings) {
      const res = await request<null>('facilitator:settings', settings);
      if (!res.ok) {
        get().pushToast(errorText(res.error.code, res.error.message), 'bad');
        return false;
      }
      get().pushToast(es.settings.saved, 'ok');
      return true;
    },

    pushToast(text, tone = 'info') {
      const id = toastSeq++;
      set((st) => ({ toasts: [...st.toasts.slice(-2), { id, text, tone }] }));
      setTimeout(() => set((st) => ({ toasts: st.toasts.filter((t) => t.id !== id) })), 3500);
    },
  };
});

export function getStoredPin(): string | null {
  return storage.get(PIN_KEY, sessionStorage);
}

/** Departamento actual del jugador (según el estado público, que es la fuente común). */
export function selectMyDepartment(s: GameStore): DepartmentId | null {
  if (!s.self || !s.state) return null;
  return s.state.players.find((p) => p.id === s.self!.id)?.department ?? null;
}
