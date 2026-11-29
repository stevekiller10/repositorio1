// Genera un Excel legible para que el ingeniero revise controles, evidencias, respuestas y motivos.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';
import { loadContent } from '../server/src/content/loader';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const result = loadContent(path.join(root, 'content'));
if (!result.content) {
  console.error('El contenido no es válido; corrígelo antes de exportarlo:');
  for (const e of result.errors) console.error(`  - ${e}`);
  process.exit(1);
}
const { content } = result;
const label: Record<string, string> = {
  conformidad: 'Cumple',
  no_conformidad: 'No cumple',
  no_aplica: 'No aplica',
};

const wb = new ExcelJS.Workbook();

const controls = wb.addWorksheet('Controles');
controls.columns = [
  { header: 'Control', width: 10 },
  { header: 'Título (paráfrasis)', width: 50 },
  { header: 'Departamento', width: 16 },
  { header: 'Qué busca el auditor', width: 90 },
  { header: 'Observaciones del ingeniero', width: 40 },
];
for (const c of content.controls) controls.addRow([c.id, c.title, c.department, c.summary, '']);

const ev = wb.addWorksheet('Evidencias');
ev.columns = [
  { header: 'Tarea', width: 26 },
  { header: 'Plantilla', width: 11 },
  { header: 'Control', width: 10 },
  { header: 'Id', width: 10 },
  { header: 'Nivel', width: 7 },
  { header: 'Evidencia', width: 80 },
  { header: 'Decisión correcta', width: 14 },
  { header: 'Motivo', width: 60 },
  { header: 'Registros (clave en mayúsculas)', width: 70 },
  { header: 'Hallazgo correcto', width: 60 },
  { header: 'Hallazgos incorrectos (distractores)', width: 70 },
  { header: 'Validada', width: 10 },
  { header: 'Observaciones del ingeniero', width: 40 },
];
for (const t of content.tasks) {
  for (const e of t.evidences) {
    ev.addRow([
      t.id,
      t.template,
      t.controlIds[0],
      e.id,
      e.difficulty,
      e.text,
      label[e.answer] ?? e.answer,
      e.why,
      e.records.map((r) => `${r.key ? r.name.toUpperCase() : r.name}: ${r.detail}`).join('\n'),
      e.finding,
      e.distractors.map((d, i) => `${i + 1}. ${d}`).join('\n'),
      e.validated ? 'Sí' : 'No',
      '',
    ]);
  }
}
for (const sheet of [controls, ev]) {
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
}
ev.eachRow((row, i) => {
  if (i > 1) row.alignment = { wrapText: true, vertical: 'top' };
});

const outDir = path.join(root, 'docs');
fs.mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, 'content-review.xlsx');
await wb.xlsx.writeFile(out);
console.log(`Archivo de revisión generado: ${out}`);
