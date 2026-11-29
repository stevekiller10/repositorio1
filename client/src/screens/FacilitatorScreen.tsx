import { useState } from 'react';
import type { FormEvent } from 'react';
import { DEPARTMENT_IDS } from '@auditas/shared';
import type { FacilitatorAction } from '@auditas/shared';
import { MatchClock } from '../components/Panels';
import { Button, Chip, CoverageBar, Panel } from '../components/ui';
import { es, formatPct, formatPoints } from '../i18n/es';
import { getStoredPin, useGame } from '../store/game';
import { ReportView } from './ReportView';
import { SettingsPanel } from './SettingsPanel';

async function downloadExcel(scope: 'all' | 'podium'): Promise<void> {
  const { pushToast } = useGame.getState();
  try {
    const res = await fetch(`/api/export?scope=${scope}`, {
      headers: { 'x-facilitator-pin': getStoredPin() ?? '' },
    });
    if (res.status === 409) return pushToast(es.facilitator.exportNone, 'bad');
    if (!res.ok) return pushToast(es.facilitator.exportError, 'bad');
    const name =
      /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ??
      'auditas.xlsx';
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  } catch {
    pushToast(es.facilitator.exportError, 'bad');
  }
}

function PinGate() {
  const [pin, setPin] = useState('');
  const login = useGame((s) => s.facilitatorLogin);
  const busy = useGame((s) => s.busy);
  const error = useGame((s) => s.formError);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (pin) void login(pin);
  };
  return (
    <div className="screen center-screen">
      <Panel className="entry-panel">
        <h1 className="screen-title">{es.facilitator.pinTitle}</h1>
        <form onSubmit={submit}>
          <label htmlFor="pin" className="kicker">
            {es.facilitator.pinLabel}
          </label>
          <input
            id="pin"
            className="text-input"
            type="password"
            autoComplete="off"
            autoFocus
            value={pin}
            onChange={(e) => setPin(e.target.value)}
          />
          <p className="help-note">{es.facilitator.pinHint}</p>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" className="btn-wide" disabled={busy || !pin}>
            {es.buttons.login}
          </Button>
        </form>
      </Panel>
    </div>
  );
}

function ExportButtons() {
  return (
    <div className="export-buttons">
      <Button className="btn-small" onClick={() => void downloadExcel('all')}>
        {es.buttons.downloadAll}
      </Button>
      <Button tone="ghost" className="btn-small" onClick={() => void downloadExcel('podium')}>
        {es.buttons.downloadPodium}
      </Button>
    </div>
  );
}

const STAGE_TONE: Record<string, string> = {
  lobby: 'var(--color-soft)',
  tutorial: 'var(--color-na)',
  practice: 'var(--color-na)',
  ready: 'var(--color-ok)',
  playing: 'var(--color-time)',
};

/** S11: panel del facilitador. */
export function FacilitatorScreen() {
  const authed = useGame((s) => s.facAuthed);
  const state = useGame((s) => s.state);
  const fac = useGame((s) => s.facilitator);
  const report = useGame((s) => s.report);
  const act = useGame((s) => s.facilitatorAction);
  const [showReport, setShowReport] = useState(false);
  const [tab, setTab] = useState<'players' | 'settings'>('players');

  if (!authed) return <PinGate />;
  if (!state) return null;

  const st = state.state;
  const run = (action: FacilitatorAction, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    void act(action);
  };

  if (st === 'ENDED' && report && showReport) {
    return (
      <div className="fac-report">
        <ReportView
          report={report}
          actions={
            <>
              <ExportButtons />
              <Button tone="ghost" className="btn-small" onClick={() => setShowReport(false)}>
                {es.facilitator.title}
              </Button>
            </>
          }
        />
      </div>
    );
  }

  const players = fac?.players ?? [];
  const stats = fac?.stats;

  return (
    <div className="screen fac-screen">
      <header className="panel topbar">
        <div className="brand">
          <h1 className="logo small">{es.facilitator.title}</h1>
          <p className="tagline">{es.gameName}</p>
        </div>
        <MatchClock />
        <Chip color="var(--color-time)">{es.states[st] ?? st}</Chip>
      </header>

      <div className="fac-body">
        <Panel className="fac-controls">
          <h2 className="panel-title">{es.facilitator.flow}</h2>
          <div className="fac-buttons">
            <Button disabled={st !== 'LOBBY'} onClick={() => run('tutorial')}>
              {es.buttons.tutorial}
            </Button>
            <Button
              tone="green"
              disabled={(st !== 'TUTORIAL' && st !== 'LOBBY') || (stats?.connected ?? 0) === 0}
              onClick={() => run('start')}
            >
              {es.buttons.startAudit}
            </Button>
            {st === 'PAUSED' ? (
              <Button tone="blue" onClick={() => run('resume')}>
                {es.buttons.resume}
              </Button>
            ) : (
              <Button tone="ghost" disabled={st !== 'PLAYING'} onClick={() => run('pause')}>
                {es.buttons.pause}
              </Button>
            )}
            <Button
              tone="red"
              disabled={st !== 'PLAYING' && st !== 'PAUSED'}
              onClick={() => run('end', es.facilitator.confirmEnd)}
            >
              {es.buttons.end}
            </Button>
            <Button
              tone="ghost"
              onClick={() => run('reset', st === 'LOBBY' ? undefined : es.facilitator.confirmReset)}
            >
              {es.buttons.newSession}
            </Button>
            <Button
              tone="blue"
              disabled={(stats?.connected ?? 0) === 0}
              onClick={() => run('restart', es.facilitator.confirmRestart(st))}
            >
              {es.buttons.playAgain}
            </Button>
          </div>

          <dl className="fac-stats">
            <div>
              <dt>{es.facilitator.connected}</dt>
              <dd>{stats?.connected ?? 0}</dd>
            </div>
            <div>
              <dt>{es.facilitator.ready}</dt>
              <dd>{stats?.ready ?? 0}</dd>
            </div>
            <div>
              <dt>{es.facilitator.playing}</dt>
              <dd>{stats?.playing ?? 0}</dd>
            </div>
            <div>
              <dt>{es.facilitator.tasks}</dt>
              <dd>{stats?.tasksCompleted ?? 0}</dd>
            </div>
          </dl>

          <p className="kicker">{es.map.coverage}</p>
          <div className="fac-cov">
            <CoverageBar value={state.coverage.total} blocks={24} label={es.map.coverage} />
            <span className="coverage-total">{formatPct(state.coverage.total)}</span>
          </div>
          <ul className="fac-dept-list">
            {DEPARTMENT_IDS.map((d) => (
              <li key={d}>
                <span>{es.departments[d].short}</span>
                <span style={{ color: `var(--color-${d})` }}>
                  {state.completed[d]}/{state.targets[d]} · {formatPct(state.coverage.byDept[d])}
                </span>
              </li>
            ))}
          </ul>
          {state.incident && (
            <p className="help-note">
              {es.map.incidentTitle}:{' '}
              {es.map.incidentProgress(state.incident.participants, state.incident.needed)}
            </p>
          )}

          <h2 className="panel-title">{es.facilitator.export}</h2>
          <ExportButtons />
          {st === 'ENDED' && report && (
            <Button tone="ghost" className="btn-small" onClick={() => setShowReport(true)}>
              {es.report.title}
            </Button>
          )}
          <p className="help-note">{es.facilitator.cleanHint}</p>
        </Panel>

        <Panel className="fac-players">
          <div className="fac-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'players'}
              className={`fac-tab${tab === 'players' ? ' on' : ''}`}
              onClick={() => setTab('players')}
            >
              {es.facilitator.tabPlayers} ({players.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'settings'}
              className={`fac-tab${tab === 'settings' ? ' on' : ''}`}
              onClick={() => setTab('settings')}
            >
              {es.facilitator.tabSettings}
            </button>
          </div>
          {tab === 'settings' && fac ? (
            <SettingsPanel
              server={fac.settings}
              editable={st === 'LOBBY' || st === 'TUTORIAL'}
              connected={stats?.connected ?? 0}
            />
          ) : players.length === 0 ? (
            <p className="help-text">{es.facilitator.noPlayers}</p>
          ) : (
            <div className="ranking-wrap">
              <table className="ranking">
                <thead>
                  <tr>
                    <th>{es.facilitator.colName}</th>
                    <th>{es.facilitator.colStage}</th>
                    <th>{es.facilitator.colDept}</th>
                    <th>{es.facilitator.colTasks}</th>
                    <th>{es.facilitator.colPts}</th>
                    <th>{es.facilitator.colAcc}</th>
                  </tr>
                </thead>
                <tbody>
                  {players.map((p) => (
                    <tr key={p.id} className={p.connected ? '' : 'away'}>
                      <td>
                        {p.name}
                        {!p.connected && <em> · {es.facilitator.offline}</em>}
                      </td>
                      <td style={{ color: STAGE_TONE[p.stage] }}>{es.stages[p.stage]}</td>
                      <td>{p.department ? es.departments[p.department].short : '—'}</td>
                      <td>{p.tasks}</td>
                      <td>{formatPoints(p.points)}</td>
                      <td>{formatPct(p.accuracy)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
