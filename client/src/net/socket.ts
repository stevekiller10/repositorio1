import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import type { AckResponse, ClientToServerEvents, ServerToClientEvents } from '@auditas/shared';
import { es } from '../i18n/es';

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: GameSocket | null = null;

/** Un solo socket por pestaña; se reconecta solo (RF-13). */
export function getSocket(): GameSocket {
  if (!socket) {
    socket = io({
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 400,
      reconnectionDelayMax: 2000,
      timeout: 6000,
    });
  }
  return socket;
}

// Compuerta de reconexión: tras una caída, socket.io envía primero lo que quedó en cola y solo
// después se vuelve a entrar con el token, y el servidor respondería NOT_JOINED. Por eso las
// peticiones normales esperan a que la sesión esté restablecida; las de identidad pasan siempre.
let gateOpen = true;
let gate: Promise<void> = Promise.resolve();
let openGate: () => void = () => undefined;

export function closeGate(): void {
  if (!gateOpen) return;
  gateOpen = false;
  gate = new Promise<void>((resolve) => {
    openGate = resolve;
  });
}

export function releaseGate(): void {
  gateOpen = true;
  openGate();
}

const IDENTITY_EVENTS: ReadonlySet<string> = new Set([
  'player:join',
  'player:rejoin',
  'viewer:join',
  'facilitator:auth',
]);

const REQUEST_TIMEOUT_MS = 8000;

/** Envía un evento con acuse y devuelve siempre una respuesta (nunca lanza). */
export function request<T>(
  event: keyof ClientToServerEvents,
  payload: unknown,
): Promise<AckResponse<T>> {
  const s = getSocket();
  return new Promise((resolve) => {
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      resolve({ ok: false, error: { code: 'INVALID_ACTION', message: es.timeout } });
    }, REQUEST_TIMEOUT_MS);
    const send = () => {
      if (done) return; // se agotó el tiempo esperando la reconexión
      (s as unknown as Socket).emit(event, payload, (res: AckResponse<T>) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(res);
      });
    };
    if (IDENTITY_EVENTS.has(event)) send();
    else void gate.then(send);
  });
}
