import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_PORT, GAME_NAME, MAX_PLAYERS } from '@auditas/shared';
import { projectRoot } from './content/loader';
import { startServer } from './index';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = projectRoot(here);

function numberFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

async function main(): Promise<void> {
  const port = numberFromEnv('PORT', DEFAULT_PORT);
  const publicUrl = process.env.PUBLIC_URL || undefined;
  const pinFromEnv = process.env.FACILITATOR_PIN || undefined;
  if (publicUrl && pinFromEnv && pinFromEnv.length < 8) {
    console.warn(
      'Aviso: el servidor es público y el PIN tiene menos de 8 caracteres. Usa uno más largo (o no definas FACILITATOR_PIN para generar uno).',
    );
  }
  const server = await startServer({
    port,
    pin: pinFromEnv,
    publicUrl,
    trustProxy: process.env.TRUST_PROXY === '1' || (!!publicUrl && process.env.TRUST_PROXY !== '0'),
    contentDir: process.env.CONTENT_DIR ?? path.join(root, 'content'),
    dataDir: process.env.DATA_DIR ?? path.join(root, 'data', 'sessions'),
    clientDir: path.join(root, 'client', 'dist'),
    maxPlayers: numberFromEnv('MAX_PLAYERS', MAX_PLAYERS),
    restore: process.env.RESTORE_SESSION !== '0',
    matchSeconds: process.env.MATCH_SECONDS
      ? numberFromEnv('MATCH_SECONDS', 0) || undefined
      : undefined,
  });

  const line = '─'.repeat(58);
  console.log(`\n${line}\n  ${GAME_NAME}\n${line}`);
  console.log(
    `  Jugadores:    ${server.joinUrls.length ? server.joinUrls.join('\n                ') : `http://localhost:${server.port}`}`,
  );
  const base = publicUrl?.replace(/\/+$/, '') ?? `http://localhost:${server.port}`;
  console.log(`  Facilitador:  ${base}/facilitador`);
  console.log(`  Proyección:   ${base}/proyeccion`);
  console.log(
    `  PIN del facilitador: ${server.pin}${process.env.FACILITATOR_PIN ? '' : '  (generado al azar)'}`,
  );
  console.log(`${line}\n  Ctrl+C para detener el servidor.\n`);

  const shutdown = () => {
    void server.close().then(() => process.exit(0));
    setTimeout(() => process.exit(0), 1500).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
