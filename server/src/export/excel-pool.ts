import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { workbookBuffer } from './excel';
import type { ExcelInput, ExportScope } from './excel';

/**
 * Genera el Excel en un hilo aparte cuando el servidor está compilado (dist/excel-worker.js existe);
 * en desarrollo y en las pruebas lo hace en el mismo hilo. Si el hilo falla, se vuelve a lo mismo.
 */
const workerFile = fileURLToPath(new URL('./excel-worker.js', import.meta.url));
let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, { resolve: (b: Buffer) => void; reject: (e: Error) => void }>();

function getWorker(): Worker | null {
  if (worker) return worker;
  if (!fs.existsSync(workerFile)) return null;
  const w = new Worker(workerFile);
  w.unref();
  w.on('message', (msg: { id: number; buf?: Uint8Array; error?: string }) => {
    const job = pending.get(msg.id);
    if (!job) return;
    pending.delete(msg.id);
    if (msg.buf) job.resolve(Buffer.from(msg.buf));
    else job.reject(new Error(msg.error ?? 'error desconocido al generar el Excel'));
  });
  const fail = (err: Error) => {
    for (const job of pending.values()) job.reject(err);
    pending.clear();
    worker = null;
  };
  w.on('error', fail);
  w.on('exit', (code) => code !== 0 && fail(new Error(`el hilo del Excel terminó (${code})`)));
  worker = w;
  return w;
}

export async function workbookBufferOffThread(
  input: ExcelInput,
  scope: ExportScope,
): Promise<Buffer> {
  const w = getWorker();
  if (!w) return workbookBuffer(input, scope);
  try {
    return await new Promise<Buffer>((resolve, reject) => {
      const id = ++seq;
      pending.set(id, { resolve, reject });
      // Se copia solo lo que el Excel necesita (sin funciones ni sockets).
      w.postMessage({
        id,
        input: { report: input.report, players: input.players, content: input.content },
        scope,
      });
    });
  } catch {
    return workbookBuffer(input, scope);
  }
}

/**
 * Crea el hilo al arrancar el servidor: crearlo detiene el bucle de eventos ≈ 250 ms, y es mejor que eso
 * pase antes de la partida que justo cuando termina y 25 jugadores esperan su informe.
 */
export function warmExcelWorker(): void {
  try {
    getWorker();
  } catch {
    /* sin hilo: el Excel se generará en el mismo hilo */
  }
}
