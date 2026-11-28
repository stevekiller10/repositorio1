import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.join(
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
  'data',
  'sessions',
);
let removed = 0;
if (fs.existsSync(dir)) {
  for (const f of fs.readdirSync(dir)) {
    if (f === '.gitkeep') continue;
    fs.rmSync(path.join(dir, f), { force: true });
    removed++;
  }
}
console.log(`Se borraron ${removed} archivos de sesiones anteriores en ${dir}.`);
