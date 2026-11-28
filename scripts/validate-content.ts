import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContent } from '../server/src/content/loader';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const strict = process.argv.includes('--strict');

const result = loadContent(path.join(root, 'content'), { strict });

for (const w of result.warnings) console.warn(`Aviso: ${w}`);

if (!result.content) {
  console.error(`\nEl contenido NO es válido (${result.errors.length} errores):`);
  for (const e of result.errors) console.error(`  - ${e}`);
  process.exit(1);
}

const { content } = result;
const playable = content.tasks.filter((t) => !t.isIncident && !t.isPractice);
const evidences = content.tasks.reduce((n, t) => n + t.evidences.length, 0);
console.log('Contenido válido.');
console.log(`  Controles:   ${content.controls.length}`);
console.log(`  Tareas:      ${playable.length} jugables + práctica + incidente`);
console.log(`  Evidencias:  ${evidences} (${result.unvalidated} sin validar)`);
if (strict) console.log('  Modo estricto: todas las evidencias están validadas.');
