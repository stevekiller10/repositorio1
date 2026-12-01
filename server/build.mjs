// Empaqueta el servidor (y los tipos compartidos) en server/dist/index.js y el hilo del Excel en
// server/dist/excel-worker.js (genera el libro sin detener el bucle de eventos del servidor).
import { build } from 'esbuild';

const common = {
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: true,
  external: ['express', 'socket.io', 'exceljs', 'qrcode', 'zod'],
  banner: {
    js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);",
  },
};
await build({ ...common, entryPoints: ['src/main.ts'], outfile: 'dist/index.js' });
await build({
  ...common,
  entryPoints: ['src/export/excel-worker.ts'],
  outfile: 'dist/excel-worker.js',
});
console.log('Servidor compilado en server/dist/index.js (y dist/excel-worker.js)');
