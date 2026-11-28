// Empaqueta el servidor (y los tipos compartidos) en un solo archivo: server/dist/index.js
import { build } from 'esbuild';

await build({
  entryPoints: ['src/main.ts'],
  outfile: 'dist/index.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: true,
  external: ['express', 'socket.io', 'exceljs', 'qrcode', 'zod'],
  banner: {
    js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);",
  },
});
console.log('Servidor compilado en server/dist/index.js');
