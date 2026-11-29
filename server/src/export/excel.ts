import ExcelJS from 'exceljs';
import { DEPARTMENT_IDS, GAME_NAME } from '@auditas/shared';
import type { DepartmentId, Report } from '@auditas/shared';
import type { Content } from '../content/loader';
import type { Player } from '../room/types';

/** Una auditoría individual: su informe (parcial si sigue en curso) y los datos del jugador. */
export interface ExcelEntry {
  report: Report;
  player: Player;
  /** Estado de la auditoría: TUTORIAL, PLAYING, PAUSED o ENDED. */
  state: string;
}

export interface ExcelInput {
  entries: readonly ExcelEntry[];
  content: Content;
  /** Momento de la exportación (milisegundos). */
  at: number;
}

const ANSWER_LABEL: Record<string, string> = {
  conformidad: 'Cumple',
  no_conformidad: 'No cumple',
  no_aplica: 'No aplica',
};
const STATE_LABEL: Record<string, string> = {
  TUTORIAL: 'En el tutorial',
  PLAYING: 'Jugando',
  PAUSED: 'En pausa',
  ENDED: 'Terminada',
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

const secs = (ms: number | null): number | string => (ms === null ? '' : Math.round(ms / 100) / 10);
const pct = (v: number | null): number | string => (v === null ? '' : Math.round(v * 100));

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

const average = (values: (number | null)[]): number | null => {
  const v = values.filter((x): x is number => x !== null);
  return v.length > 0 ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

export async function buildWorkbook(input: ExcelInput): Promise<ExcelJS.Workbook> {
  const { entries, content } = input;
  const wb = new ExcelJS.Workbook();
  wb.creator = GAME_NAME;
  wb.created = new Date(input.at);

  const deptName = (id: DepartmentId) => content.departments.find((d) => d.id === id)?.name ?? id;
  const ordered = [...entries].sort((a, b) => a.player.name.localeCompare(b.player.name, 'es'));

  // ---- Resumen ----
  const resumen = wb.addWorksheet('Resumen');
  resumen.columns = [{ header: 'Concepto' }, { header: 'Valor' }];
  const finished = entries.filter((e) => e.state === 'ENDED');
  const count = (f: (e: ExcelEntry) => boolean) => entries.filter(f).length;
  const rows: [string, string | number][] = [
    ['Fecha de la exportación', new Date(input.at).toLocaleString('es-EC')],
    ['Estudiantes', entries.length],
    ['Auditorías terminadas', finished.length],
    ['Auditorías en curso', entries.length - finished.length],
    ['Tareas completadas (total)', entries.reduce((n, e) => n + e.report.totalTasks, 0)],
    ['Precisión media (%)', pct(average(entries.map((e) => e.report.accuracy)))],
    ['Razonamiento medio (%)', pct(average(entries.map((e) => e.report.reasoning)))],
    ['Cobertura media (%)', pct(average(entries.map((e) => e.report.coverage.total)))],
    ['No conformidades mayores (tareas)', entries.reduce((n, e) => n + e.report.ncMajor, 0)],
    ['No conformidades menores (tareas)', entries.reduce((n, e) => n + e.report.ncMinor, 0)],
    ['Dictamen: conforme', count((e) => e.report.opinion === 'conforme')],
    ['Dictamen: con observaciones', count((e) => e.report.opinion === 'observaciones')],
    ['Dictamen: no conforme', count((e) => e.report.opinion === 'no_conforme')],
    ['Medalla de oro', count((e) => e.report.medal === 'oro')],
    ['Medalla de plata', count((e) => e.report.medal === 'plata')],
    ['Medalla de bronce', count((e) => e.report.medal === 'bronce')],
  ];
  for (const [k, v] of rows) resumen.addRow([k, v]);
  styleHeader(resumen);
  fitColumns(resumen, [38, 28]);

  // ---- Resultados (una fila por estudiante) ----
  const resultados = wb.addWorksheet('Resultados');
  resultados.columns = [
    { header: 'Nombre' },
    { header: 'Estado' },
    { header: 'Medalla' },
    { header: 'Dictamen' },
    { header: 'Puntos' },
    { header: 'Tareas hechas' },
    { header: 'Cobertura (%)' },
    { header: 'Precisión (%)' },
    { header: 'Razonamiento (%)' },
    { header: 'NC mayores' },
    { header: 'NC menores' },
    { header: 'Tiempo total (min)' },
    { header: 'Desconexiones' },
    ...DEPARTMENT_IDS.map((d) => ({ header: `Tareas en ${deptName(d)}` })),
  ];
  for (const e of ordered) {
    const r = e.report;
    resultados.addRow([
      e.player.name,
      STATE_LABEL[e.state] ?? e.state,
      r.medal.charAt(0).toUpperCase() + r.medal.slice(1),
      OPINION_LABEL[r.opinion] ?? r.opinion,
      r.summary.points,
      r.summary.tasks,
      pct(r.coverage.total),
      pct(r.accuracy),
      pct(r.reasoning),
      r.ncMajor,
      r.ncMinor,
      Math.round(r.summary.totalTimeMs / 600) / 100,
      r.disconnections,
      ...DEPARTMENT_IDS.map((d) => r.summary.tasksByDept[d]),
    ]);
  }
  styleHeader(resultados);
  fitColumns(resultados, [28, 16, 10, 26, 9, 13, 13, 13, 16, 11, 11, 17, 14, 22, 22, 22, 22]);

  // ---- Detalle (un renglón por caso) ----
  const detalle = wb.addWorksheet('Detalle');
  detalle.columns = [
    { header: 'Nombre' },
    { header: 'Hora' },
    { header: 'Departamento' },
    { header: 'Control' },
    { header: 'Nivel' },
    { header: 'Tipo' },
    { header: 'Caso' },
    { header: 'Decisión dada' },
    { header: 'Decisión correcta' },
    { header: 'Acierto' },
    { header: 'Hallazgo redactado' },
    { header: 'Criterios cumplidos' },
    { header: 'Tiempo (s)' },
    { header: 'Puntos' },
    { header: 'No conformidad' },
  ];
  const label = (v: string | null) => (v === null ? 'Sin respuesta' : (ANSWER_LABEL[v] ?? v));
  const sorted = ordered
    .flatMap((e) => e.player.answers.map((rec) => ({ name: e.player.name, rec })))
    .sort((a, b) => a.name.localeCompare(b.name, 'es') || a.rec.submittedAt - b.rec.submittedAt);
  for (const { name, rec } of sorted) {
    rec.items.forEach((item, i) => {
      detalle.addRow([
        name,
        new Date(rec.submittedAt).toLocaleTimeString('es-EC'),
        deptName(rec.department),
        item.controlId,
        rec.level,
        rec.kind === 'incident' ? 'Incidente' : 'Tarea',
        item.text,
        label(item.given),
        label(item.answer),
        item.correct ? 'Sí' : 'No',
        item.note,
        item.criteriaMet === undefined ? '' : `${item.criteriaMet} de ${item.criteriaTotal}`,
        // El tiempo, los puntos y la no conformidad son de la tarea completa: van en el primer caso.
        i === 0 ? secs(rec.timeUsedMs) : '',
        i === 0 ? rec.pointsAwarded : '',
        i === 0 && rec.kind === 'task' ? (NC_LABEL[rec.nc ?? 'none'] ?? '') : '',
      ]);
    });
  }
  styleHeader(detalle);
  fitColumns(detalle, [24, 12, 22, 10, 7, 11, 60, 14, 14, 9, 60, 14, 11, 9, 20]);

  // ---- Controles (todo el grupo) ----
  const controles = wb.addWorksheet('Controles');
  controles.columns = [
    { header: 'Control' },
    { header: 'Título' },
    { header: 'Departamento' },
    { header: 'Casos resueltos' },
    { header: 'Decisiones correctas' },
    { header: 'Acierto (%)' },
  ];
  const byControl = new Map<string, { title: string; dept: DepartmentId; n: number; ok: number }>();
  for (const e of entries) {
    for (const c of e.report.controlStats) {
      const cur = byControl.get(c.controlId) ?? { title: c.title, dept: c.department, n: 0, ok: 0 };
      cur.n += c.attempts;
      cur.ok += c.correct;
      byControl.set(c.controlId, cur);
    }
  }
  for (const [id, c] of [...byControl].sort((a, b) =>
    a[0].localeCompare(b[0], 'es', { numeric: true }),
  )) {
    controles.addRow([
      id,
      c.title,
      deptName(c.dept),
      c.n,
      c.ok,
      c.n > 0 ? Math.round((c.ok / c.n) * 100) : '',
    ]);
  }
  styleHeader(controles);
  fitColumns(controles, [10, 50, 26, 16, 20, 12]);

  // ---- No conformidades (por control, todo el grupo) ----
  const nc = wb.addWorksheet('No conformidades');
  nc.columns = [
    { header: 'Control' },
    { header: 'Título' },
    { header: 'Departamento' },
    { header: 'Tareas completadas' },
    { header: 'No conformidades mayores' },
    { header: 'No conformidades menores' },
  ];
  const ncByControl = new Map<
    string,
    { title: string; dept: DepartmentId; tasks: number; major: number; minor: number }
  >();
  for (const e of entries) {
    for (const c of e.report.ncByControl) {
      const cur = ncByControl.get(c.controlId) ?? {
        title: c.title,
        dept: c.department,
        tasks: 0,
        major: 0,
        minor: 0,
      };
      cur.tasks += c.tasks;
      cur.major += c.major;
      cur.minor += c.minor;
      ncByControl.set(c.controlId, cur);
    }
  }
  for (const [id, c] of [...ncByControl].sort(
    (a, b) =>
      b[1].major - a[1].major ||
      b[1].minor - a[1].minor ||
      a[0].localeCompare(b[0], 'es', { numeric: true }),
  )) {
    nc.addRow([id, c.title, deptName(c.dept), c.tasks, c.major, c.minor]);
  }
  styleHeader(nc);
  fitColumns(nc, [10, 50, 26, 18, 24, 24]);

  return wb;
}

export async function workbookBuffer(input: ExcelInput): Promise<Buffer> {
  const wb = await buildWorkbook(input);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
