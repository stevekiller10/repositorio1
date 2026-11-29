import type { AckResponse, ErrorCode } from '@auditas/shared';

export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  INVALID_PAYLOAD: 'Los datos enviados no son válidos.',
  RATE_LIMIT: 'Vas demasiado rápido. Espera un momento.',
  NAME_REQUIRED: 'Escribe tu nombre oficial para entrar.',
  ROOM_FULL: 'La sala está llena.',
  UNKNOWN_TOKEN: 'No se encontró tu partida. Entra de nuevo con tu nombre.',
  NOT_JOINED: 'Primero debes entrar con tu nombre.',
  NOT_AUTHORIZED: 'Esta acción es solo para el facilitador.',
  BAD_PIN: 'El PIN no es correcto.',
  INVALID_ACTION: 'Esa acción no está disponible ahora.',
  GAME_NOT_PLAYING: 'La auditoría todavía no ha empezado.',
  GAME_PAUSED: 'La auditoría está en pausa.',
  GAME_ENDED: 'La auditoría ya terminó.',
  NOT_IN_TUTORIAL: 'La práctica solo está disponible durante el tutorial.',
  TASK_NOT_FOUND: 'Esa tarea no existe.',
  TASK_DONE: 'Ya completaste esta tarea.',
  TASK_LOCKED: 'Completa antes la tarea anterior de este departamento.',
  INCIDENT_NOT_ACTIVE: 'No hay un incidente activo.',
  INCIDENT_ALREADY_JOINED: 'Ya aportaste a este incidente.',
  INSTANCE_NOT_FOUND: 'Esa tarea ya no está abierta.',
  INSTANCE_NOT_YOURS: 'Esa tarea pertenece a otro jugador.',
  ALREADY_SUBMITTED: 'Esa tarea ya se envió.',
};

export function ok<T>(data: T): AckResponse<T> {
  return { ok: true, data };
}

export function fail<T = never>(code: ErrorCode, message?: string): AckResponse<T> {
  return { ok: false, error: { code, message: message ?? ERROR_MESSAGES[code] } };
}
