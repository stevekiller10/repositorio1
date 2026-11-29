import ExcelJS from 'exceljs';
import { DEPARTMENT_IDS, GAME_NAME } from '@auditas/shared';
import type { DepartmentId, Report } from '@auditas/shared';
import type { Content } from '../content/loader';
import type { Player } from '../room/types';

export type ExportScope = 'all' | 'podium';

export interface ExcelInput {
  report: Report;
  players: readonly Player[];
  content: Content;
}

const ANSWER_LABEL: Record<string, string> = {
  conformidad: 'Cumple',
  no_conformidad: 'No cumple',
  no_aplica: 'No aplica',
};
const AWARD_LABEL: Record<string, string> = {
  eagle_eye: 'Ojo de águila',
  lightning: 'Rayo',
  all_terrain: 'Todoterreno',
  sniper: 'Francotirador',
  team_spirit: 'Espíritu de equipo',
};
const OPINION_LABEL: Record<string, string> = {
  conforme: 'Conforme',
  observaciones: 'Conforme con observaciones',
  no_conforme: 'No conforme',
};
const NC_LABEL: Record<string, string> = {
  none: 'Sin no conformidad',
  minor: 'Menor',
  major: 'Mayor',
};
const TEMPLATE_LABEL: Record<string, string> = {
  classify: 'Clasificar',
  recognize: 'Reconocer',
  matrix: 'Emparejar',
  table_review: 'Revisar tabla',
  hotspots: 'Inspeccionar',
  sequence: 'Ordenar',
};

const secs = (ms: number | null): number | string => (ms === null ? '' : Math.round(ms / 100) / 10);

export function exportFileName(at: number): string {
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, '0');
  return `auditas-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.xlsx`;
}

function styleHeader(sheet: ExcelJS.Worksheet): void {
  const row = sheet.getRow(1);
  row.font = { bold: true, color: { argb: 'FF0B0E1C' } };
  row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFC857' } };
  row.alignment = { vertical: 'middle' };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
}

function fitColumns(sheet: ExcelJS.Worksheet, widths: number[]): void {
  widths.forEach((w, i) => {
    sheet.getColumn(i + 1).width = w;
  });
}

export async function buildWorkbook(
  input: ExcelInput,
  scope: ExportScope,
): Promise<ExcelJS.Workbook> {
  const { report, players, content } = input;
  const wb = new ExcelJS.Workbook();
  wb.creator = GAME_NAME;
  wb.created = new Date(report.endedAt);

  const deptName = (id: DepartmentId) => content.departments.find((d) => d.id === id)?.name ?? id;
  const keep = new Set(
    (scope === 'podium' ? report.podium : report.ranking).map((r) => r.playerId),
  );

  // ---- Resumen ----
  const resumen = wb.addWorksheet('Resumen');
  resumen.columns = [
    { header: 'Concepto', key: 'k' },
    { header: 'Valor', key: 'v' },
  ];
  const rows: [string, string | number][] = [
    ['Fecha', new Date(report.endedAt).toLocaleString('es-EC')],
    ['Estado de la auditoría', report.status === 'complete' ? 'Completa' : 'Parcial'],
    [
      'Motivo del fin',
      {
        complete: 'Cobertura al 100 %',
        time: 'Tiempo agotado',
        facilitator: 'Decisión del facilitador',
      }[report.endReason],
    ],
    ['Medalla del equipo', report.medal.charAt(0).toUpperCase() + report.medal.slice(1)],
    [
      'Precisión del equipo (%)',
      report.teamAccuracy === null ? '' : Math.round(report.teamAccuracy * 100),
    ],
    ['Cobertura total (%)', Math.round(report.coverage.total * 100)],
    ...DEPARTMENT_IDS.map((d): [string, number] => [
      `Cobertura ${deptName(d)} (%)`,
      Math.round(report.coverage.byDept[d] * 100),
    ]),
    ['Dictamen de la auditoría', OPINION_LABEL[report.opinion] ?? report.opinion],
    ['No conformidades mayores (tareas)', report.ncMajor],
    ['No conformidades menores (tareas)', report.ncMinor],
    ['Tareas completadas', report.totalTasks],
    ['Jugadores al inicio', report.playersAtStart],
    ['Jugadores al final', report.playersAtEnd],
    ['Desconexiones', report.disconnections],
    ...report.incidents.map((i): [string, string] => [
      `Incidente ${i.id} (minuto ${Math.floor(i.startsAtSec / 60)}:${String(i.startsAtSec % 60).padStart(2, '0')})`,
      !i.started
        ? 'No llegó a ocurrir'
        : i.success
          ? `Resuelto (${i.participants} auditores)`
          : `Fallido (${i.participants} auditores)`,
    ]),
  ];
  for (const [k, v] of rows) resumen.addRow({ k, v });
  styleHeader(resumen);
  fitColumns(resumen, [38, 34]);

  // ---- Ranking ----
  const ranking = wb.addWorksheet('Ranking');
  ranking.columns = [
    { header: 'Puesto' },
    { header: 'Nombre' },
    { header: 'Puntos' },
    { header: 'Precisión (%)' },
    { header: 'Tareas hechas' },
    { header: 'NC mayores' },
    { header: 'NC menores' },
    { header: 'Tiempo medio por tarea (s)' },
    ...DEPARTMENT_IDS.map((d) => ({ header: `Tareas en ${deptName(d)}` })),
    { header: 'Reconocimientos' },
  ];
  for (const r of report.ranking.filter((x) => keep.has(x.playerId))) {
    ranking.addRow([
      r.rank,
      r.name,
      r.points,
      r.accuracy === null ? '' : Math.round(r.accuracy * 100),
      r.tasks,
      r.ncMajor,
      r.ncMinor,
      secs(r.avgTaskMs),
      ...DEPARTMENT_IDS.map((d) => r.tasksByDept[d]),
      r.awards.map((a) => AWARD_LABEL[a] ?? a).join(', '),
    ]);
  }
  styleHeader(ranking);
  fitColumns(ranking, [8, 28, 10, 14, 14, 12, 12, 26, 24, 24, 24, 24, 36]);

  // ---- Detalle ----
  const detalle = wb.addWorksheet('Detalle');
  detalle.columns = [
    { header: 'Nombre' },
    { header: 'Hora' },
    { header: 'Departamento' },
    { header: 'Control' },
    { header: 'Plantilla' },
    { header: 'Nivel' },
    { header: 'Tipo' },
    { header: 'Evidencia' },
    { header: 'Respuesta dada' },
    { header: 'Respuesta correcta' },
    { header: 'Acierto' },
    { header: 'Tiempo (s)' },
    { header: 'Puntos' },
    { header: 'No conformidad' },
  ];
  const label = (v: string | null) => (v === null ? 'Sin respuesta' : (ANSWER_LABEL[v] ?? v));
  const sorted = players
    .filter((p) => keep.has(p.id))
    .flatMap((p) => p.answers.map((rec) => ({ p, rec })))
    .sort((a, b) => a.rec.submittedAt - b.rec.submittedAt);
  for (const { p, rec } of sorted) {
    rec.items.forEach((item, i) => {
      detalle.addRow([
        p.name,
        new Date(rec.submittedAt).toLocaleTimeString('es-EC'),
        deptName(rec.department),
        item.controlId,
        TEMPLATE_LABEL[rec.template] ?? rec.template,
        rec.level,
        rec.kind === 'incident' ? 'Incidente' : 'Tarea',
        item.text,
        // Las plantillas con varias partes traen su texto legible; las demás, la etiqueta de la categoría.
        item.givenLabel ?? label(item.given),
        item.answerLabel ?? label(item.answer),
        item.correct ? 'Sí' : 'No',
        // El tiempo y los puntos son de la tarea completa: se anotan en la primera fila.
        i === 0 ? secs(rec.timeUsedMs) : '',
        i === 0 ? rec.pointsAwarded : '',
        i === 0 && rec.kind === 'task' ? (NC_LABEL[rec.nc ?? 'none'] ?? '') : '',
      ]);
    });
  }
  styleHeader(detalle);
  fitColumns(detalle, [24, 12, 20, 10, 12, 7, 11, 70, 16, 16, 9, 11, 9, 20]);

  // ---- Controles ----
  const controles = wb.addWorksheet('Controles');
  controles.columns = [
    { header: 'Control' },
    { header: 'Título' },
    { header: 'Departamento' },
    { header: 'Intentos' },
    { header: 'Aciertos' },
    { header: 'Acierto (%)' },
  ];
  for (const c of report.controlStats) {
    controles.addRow([
      c.controlId,
      c.title,
      deptName(c.department),
      c.attempts,
      c.correct,
      c.accuracy === null ? '' : Math.round(c.accuracy * 100),
    ]);
  }
  styleHeader(controles);
  fitColumns(controles, [10, 50, 22, 10, 10, 12]);

  // ---- No conformidades (por control) ----
  const nc = wb.addWorksheet('No conformidades');
  nc.columns = [
    { header: 'Control' },
    { header: 'Título' },
    { header: 'Departamento' },
    { header: 'Tareas completadas' },
    { header: 'No conformidades mayores' },
    { header: 'No conformidades menores' },
  ];
  for (const c of report.ncByControl) {
    nc.addRow([c.controlId, c.title, deptName(c.department), c.tasks, c.major, c.minor]);
  }
  styleHeader(nc);
  fitColumns(nc, [10, 50, 26, 18, 24, 24]);

  return wb;
}

export async function workbookBuffer(input: ExcelInput, scope: ExportScope): Promise<Buffer> {
  const wb = await buildWorkbook(input, scope);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
