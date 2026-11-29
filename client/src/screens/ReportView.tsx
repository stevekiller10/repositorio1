import { useState } from 'react';
import { DEPARTMENT_IDS } from '@auditas/shared';
import type { Report, RankingEntry } from '@auditas/shared';
import { Avatar } from '../components/Avatar';
import { CheckIcon } from '../components/Icons';
import { Button, Chip, MiniBar, Panel, deptColor } from '../components/ui';
import { es, formatPct, formatPoints, truncateName } from '../i18n/es';

const MEDAL_COLOR = { oro: '#FFC857', plata: '#AEB4D6', bronce: '#FF9F5A' } as const;
const PODIUM_COLORS = ['#FFC857', '#AEB4D6', '#FF9F5A'];

function Podium({ podium, selfId }: { podium: RankingEntry[]; selfId: string | null }) {
  // Orden visual: 2.º, 1.º, 3.º
  const slots = [podium[1], podium[0], podium[2]];
  const heights = [140, 190, 108];
  return (
    <div className="podium" aria-label={es.report.podium}>
      {slots.map((entry, i) => {
        const place = [2, 1, 3][i]!;
        if (!entry) return <div key={place} className="podium-slot empty" />;
        return (
          <div key={entry.playerId} className="podium-slot">
            <Avatar palette={entry.palette} size={4} />
            <p className="podium-name">
              {truncateName(entry.name)}
              {entry.playerId === selfId ? ` ${es.report.you}` : ''}
            </p>
            <p className="podium-sub">
              {formatPoints(entry.points)} {es.report.pts} · {formatPct(entry.accuracy)}
            </p>
            <div
              className="podium-block"
              style={{ height: heights[i], background: PODIUM_COLORS[place - 1] }}
            >
              <span>{place}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Awards({ report }: { report: Report }) {
  const colors = [
    'var(--color-ok)',
    'var(--color-time)',
    'var(--color-na)',
    'var(--color-gerencia)',
    'var(--color-seguridad)',
  ];
  return (
    <ul className="awards">
      {report.awards.map((a, i) => (
        <li key={a.id} className="award" style={{ borderColor: colors[i % colors.length] }}>
          <p className="award-name" style={{ color: colors[i % colors.length] }}>
            {es.awards[a.id].name}
          </p>
          <p className="award-winner">{a.name ? truncateName(a.name) : es.report.noWinner}</p>
          <p className="award-desc">{es.awards[a.id].desc}</p>
        </li>
      ))}
    </ul>
  );
}

function RankingTable({ report, selfId }: { report: Report; selfId: string | null }) {
  const h = es.report.rankHeaders;
  return (
    <div className="ranking-wrap">
      <table className="ranking">
        <thead>
          <tr>
            <th>{h.rank}</th>
            <th>{h.name}</th>
            <th>{h.pts}</th>
            <th>{h.acc}</th>
            <th>{h.tasks}</th>
          </tr>
        </thead>
        <tbody>
          {report.ranking.map((r) => (
            <tr key={r.playerId} className={r.playerId === selfId ? 'me' : ''}>
              <td>{r.rank}</td>
              <td>
                {r.name}
                {r.playerId === selfId ? ` ${es.report.you}` : ''}
              </td>
              <td>{formatPoints(r.points)}</td>
              <td>{formatPct(r.accuracy)}</td>
              <td>{r.tasks}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface ReportViewProps {
  report: Report;
  selfId?: string | null;
  /** Acciones extra en la barra superior (por ejemplo, descargar el Excel). */
  actions?: React.ReactNode;
  /** Si se pasa, las pestañas del ranking muestran también un pie con el motivo del fin. */
  showEndReason?: boolean;
}

/** S10: informe y podio, reutilizado por el jugador, el facilitador y la proyección. */
export function ReportView({
  report,
  selfId = null,
  actions,
  showEndReason = true,
}: ReportViewProps) {
  const [tab, setTab] = useState<'podio' | 'ranking'>('podio');
  const complete = report.status === 'complete';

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
          <div className="report-tabs">
            <h2 className="panel-title">
              {tab === 'podio' ? es.report.podium : es.report.ranking}
            </h2>
            <Button
              tone="ghost"
              className="btn-small"
              onClick={() => setTab(tab === 'podio' ? 'ranking' : 'podio')}
            >
              {tab === 'podio' ? es.report.ranking.toUpperCase() : es.report.podium}
            </Button>
          </div>
          {report.ranking.length === 0 ? (
            <p className="help-text">{es.report.noPlayers}</p>
          ) : tab === 'podio' ? (
            <>
              <Podium podium={report.podium} selfId={selfId} />
              <Awards report={report} />
            </>
          ) : (
            <RankingTable report={report} selfId={selfId} />
          )}
        </Panel>

        <Panel className="report-right">
          <h2 className="panel-title">{es.report.team}</h2>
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
          <hr className="rule" />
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
            {report.ncByControl.filter((c) => c.major + c.minor > 0).length === 0 && (
              <li className="help-text">{es.report.ncNone}</li>
            )}
            {report.ncByControl
              .filter((c) => c.major + c.minor > 0)
              .slice(0, 3)
              .map((c) => (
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
          <dl className="team-stats">
            <div>
              <dt>{es.report.teamAccuracy}</dt>
              <dd>{formatPct(report.teamAccuracy)}</dd>
            </div>
            <div>
              <dt>{es.report.coverage}</dt>
              <dd>{formatPct(report.coverage.total)}</dd>
            </div>
            <div>
              <dt>{es.report.tasks}</dt>
              <dd>{report.totalTasks}</dd>
            </div>
          </dl>
          {showEndReason && <p className="help-note">{es.report.endReasons[report.endReason]}</p>}
          <Chip className="chip-cream thanks-chip">{es.report.thanks}</Chip>
        </Panel>
      </div>
    </div>
  );
}
