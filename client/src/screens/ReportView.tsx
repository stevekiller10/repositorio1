import { DEPARTMENT_IDS } from '@auditas/shared';
import type { Report } from '@auditas/shared';
import { Avatar } from '../components/Avatar';
import { CheckIcon } from '../components/Icons';
import { Chip, MiniBar, Panel, deptColor } from '../components/ui';
import { es, formatClock, formatPct, formatPoints, truncateName } from '../i18n/es';

const MEDAL_COLOR = { oro: '#FFC857', plata: '#AEB4D6', bronce: '#FF9F5A' } as const;

interface ReportViewProps {
  report: Report;
  /** Acciones extra en la barra superior (por ejemplo, empezar otra auditoría). */
  actions?: React.ReactNode;
}

/** S10: informe personal de una auditoría individual. */
export function ReportView({ report, actions }: ReportViewProps) {
  const complete = report.status === 'complete';
  const me = report.summary;
  const flagged = report.ncByControl.filter((c) => c.major + c.minor > 0).slice(0, 4);

  return (
    <div className="screen report-screen">
      <header className="panel report-top">
        <h1 className="report-title">{es.report.title}</h1>
        <span className={`status-chip ${complete ? 'ok' : 'partial'}`}>
          {complete && <CheckIcon size={2} />}
          {complete ? es.report.complete : es.report.partial}
        </span>
        <span className="medal-chip" style={{ background: MEDAL_COLOR[report.medal] }}>
          {es.report.quality(es.medals[report.medal])}
        </span>
        <span className={`opinion-chip opinion-${report.opinion}`} title={es.report.opinionLabel}>
          {es.report.opinionLabel}: {es.report.opinion[report.opinion]}
        </span>
        <span className="top-spacer" />
        {actions}
      </header>

      <div className="report-body">
        <Panel className="report-left">
          <div className="report-person">
            <Avatar palette={me.palette} size={4} />
            <div>
              <p className="podium-name">{truncateName(me.name, 30)}</p>
              <p className="big-points">{formatPoints(me.points)}</p>
              <p className="podium-sub">{es.report.points}</p>
            </div>
          </div>
          <dl className="team-stats">
            <div>
              <dt>{es.report.accuracy}</dt>
              <dd>{formatPct(report.accuracy)}</dd>
            </div>
            <div>
              <dt>{es.report.reasoning}</dt>
              <dd>{formatPct(report.reasoning)}</dd>
            </div>
            <div>
              <dt>{es.report.coverage}</dt>
              <dd>{formatPct(report.coverage.total)}</dd>
            </div>
            <div>
              <dt>{es.report.tasks}</dt>
              <dd>{report.totalTasks}</dd>
            </div>
            <div>
              <dt>{es.report.time}</dt>
              <dd>{formatClock(me.totalTimeMs)}</dd>
            </div>
          </dl>
          <hr className="rule" />
          <p className="kicker">{es.report.deptAccuracy}</p>
          <ul className="acc-list">
            {DEPARTMENT_IDS.map((d) => (
              <li key={d}>
                <span>{es.departments[d].short}</span>
                <MiniBar value={report.deptAccuracy[d] ?? 0} color={deptColor(d)} />
                <span className="pct">{formatPct(report.deptAccuracy[d])}</span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel className="report-right">
          <p className="kicker">{es.report.ncTitle}</p>
          <div className="nc-counters">
            <div className="nc-counter nc-major">
              <b>{report.ncMajor}</b>
              <span>{es.report.ncMajor}</span>
            </div>
            <div className="nc-counter nc-minor">
              <b>{report.ncMinor}</b>
              <span>{es.report.ncMinor}</span>
            </div>
          </div>
          <ul className="worst">
            {flagged.length === 0 && <li className="help-text">{es.report.ncNone}</li>}
            {flagged.map((c) => (
              <li key={c.controlId} className="worst-item">
                <span className="worst-id">{c.controlId}</span>
                <span className="worst-title">{c.title}</span>
                <span className="worst-pct">
                  {c.major}M · {c.minor}m
                </span>
              </li>
            ))}
          </ul>
          <hr className="rule" />
          <p className="kicker">{es.report.worstControls}</p>
          <ul className="worst">
            {report.worstControls.length === 0 && <li className="help-text">{es.report.noData}</li>}
            {report.worstControls.map((c) => (
              <li key={c.controlId} className="worst-item">
                <span className="worst-id">{c.controlId}</span>
                <span className="worst-title">{c.title}</span>
                <span className="worst-pct">{formatPct(c.accuracy)}</span>
              </li>
            ))}
          </ul>
          <p className="help-note">{es.report.endReasons[report.endReason]}</p>
          <Chip className="chip-cream thanks-chip">{es.report.thanks}</Chip>
        </Panel>
      </div>
    </div>
  );
}
