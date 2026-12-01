// Hilo aparte que genera el Excel: así el bucle de eventos del servidor no se detiene mientras se arma
// el libro (con 25 jugadores tarda unos 250 ms de CPU) y la partida sigue fluida.
import { parentPort } from 'node:worker_threads';
import { workbookBuffer } from './excel';
import type { ExcelInput, ExportScope } from './excel';

interface Job {
  id: number;
  input: ExcelInput;
  scope: ExportScope;
}

parentPort?.on('message', (job: Job) => {
  workbookBuffer(job.input, job.scope).then(
    (buf) => parentPort!.postMessage({ id: job.id, buf }),
    (err: unknown) => parentPort!.postMessage({ id: job.id, error: String(err) }),
  );
});
