import { useState } from 'react';
import type { FormEvent } from 'react';
import { Button, Chip, Panel } from '../components/ui';
import { es, formatClock, formatPct, formatPoints } from '../i18n/es';
import { getStoredPin, useGame } from '../store/game';
import { SettingsPanel } from './SettingsPanel';

async function downloadExcel(): Promise<void> {
  const { pushToast } = useGame.getState();
  try {
    const res = await fetch('/api/export', {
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

const AUDIT_TONE: Record<string, string> = {
  TUTORIAL: 'var(--color-na)',
  PLAYING: 'var(--color-time)',
  PAUSED: 'var(--color-bad)',
  ENDED: 'var(--color-ok)',
};

/** S11: panel del docente. Cada estudiante juega su propia auditoría; aquí se ven y se descargan. */
export function FacilitatorScreen() {
  const authed = useGame((s) => s.facAuthed);
  const catalog = useGame((s) => s.catalog);
  const fac = useGame((s) => s.facilitator);
  const act = useGame((s) => s.facilitatorAction);
  const [tab, setTab] = useState<'players' | 'settings'>('players');

  if (!authed) return <PinGate />;
  if (!fac) return null;

  const total = catalog?.tasks.filter((t) => !t.isIncident && !t.isPractice).length ?? 0;
  const players = fac.players;
  const stats = fac.stats;
  const run = (action: 'end' | 'reset', confirmText: string) => {
    if (window.confirm(confirmText)) void act(action);
  };

  return (
    <div className="screen fac-screen">
      <header className="panel topbar">
        <div className="brand">
          <h1 className="logo small">{es.facilitator.title}</h1>
          <p className="tagline">{es.gameName}</p>
        </div>
        <Chip color="var(--color-time)">
          {es.facilitator.students}: {stats.total}
        </Chip>
      </header>

      <div className="fac-body">
        <Panel className="fac-controls">
          <p className="help-text">{es.facilitator.howTo}</p>
          <dl className="fac-stats">
            <div>
              <dt>{es.facilitator.connected}</dt>
              <dd>{stats.connected}</dd>
            </div>
            <div>
              <dt>{es.facilitator.playing}</dt>
              <dd>{stats.playing}</dd>
            </div>
            <div>
              <dt>{es.facilitator.finished}</dt>
              <dd>{stats.finished}</dd>
            </div>
            <div>
              <dt>{es.facilitator.tasks}</dt>
              <dd>{stats.tasksCompleted}</dd>
            </div>
          </dl>

          <h2 className="panel-title">{es.facilitator.export}</h2>
          <div className="export-buttons">
            <Button className="btn-small" onClick={() => void downloadExcel()}>
              {es.buttons.downloadAll}
            </Button>
          </div>

          <div className="fac-buttons">
            <Button
              tone="red"
              className="btn-small"
              disabled={stats.playing === 0}
              onClick={() => run('end', es.facilitator.confirmEnd)}
            >
              {es.buttons.endAll}
            </Button>
            <Button
              tone="ghost"
              className="btn-small"
              disabled={stats.total === 0}
              onClick={() => run('reset', es.facilitator.confirmClear)}
            >
              {es.buttons.clearAll}
            </Button>
          </div>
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
          {tab === 'settings' ? (
            <SettingsPanel server={fac.settings} />
          ) : players.length === 0 ? (
            <p className="help-text">{es.facilitator.noPlayers}</p>
          ) : (
            <div className="ranking-wrap">
              <table className="ranking">
                <thead>
                  <tr>
                    <th>{es.facilitator.colName}</th>
                    <th>{es.facilitator.colState}</th>
                    <th>{es.facilitator.colTasks}</th>
                    <th>{es.facilitator.colCoverage}</th>
                    <th>{es.facilitator.colPts}</th>
                    <th>{es.facilitator.colAcc}</th>
                    <th>{es.facilitator.colNc}</th>
                    <th>{es.facilitator.colTime}</th>
                  </tr>
                </thead>
                <tbody>
                  {players.map((p) => (
                    <tr key={p.id} className={p.connected ? '' : 'away'}>
                      <td>
                        {p.name}
                        {!p.connected && p.audit !== 'ENDED' && (
                          <em> · {es.facilitator.offline}</em>
                        )}
                      </td>
                      <td style={{ color: AUDIT_TONE[p.audit] }}>
                        {es.states[p.audit] ?? p.audit}
                      </td>
                      <td>
                        {p.tasks}/{total}
                      </td>
                      <td>{formatPct(p.coverage)}</td>
                      <td>{formatPoints(p.points)}</td>
                      <td>{formatPct(p.accuracy)}</td>
                      <td>
                        {p.ncMajor} / {p.ncMinor}
                      </td>
                      <td>{p.audit === 'PLAYING' ? formatClock(p.remainingMs) : '—'}</td>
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
