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

const PHASE_TONE: Record<string, string> = {
  LOBBY: 'var(--color-na)',
  PLAYING: 'var(--color-ok)',
  PAUSED: 'var(--color-bad)',
  ENDED: 'var(--color-time)',
};

const AUDIT_TONE: Record<string, string> = {
  TUTORIAL: 'var(--color-na)',
  PLAYING: 'var(--color-time)',
  PAUSED: 'var(--color-bad)',
  ENDED: 'var(--color-ok)',
};

/** S11: panel del docente. Controla la partida común (sala de espera, inicio, pausa, fin) y ve a cada estudiante. */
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
  const phase = fac.phase;
  const readyCount = players.filter((p) => p.stage === 'ready').length;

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
        <Chip color={PHASE_TONE[phase]}>
          {es.facilitator.phaseLabel}: {es.facilitator.phases[phase]}
        </Chip>
        <span className="fac-clock" role="timer" aria-label={es.facilitator.clock}>
          {formatClock(fac.remainingMs)}
        </span>
      </header>

      <div className="fac-body">
        <Panel className="fac-controls">
          <p className="help-text">{es.facilitator.howTo}</p>
          {phase === 'LOBBY' && (
            <p className="help-note">{es.facilitator.inLobby(stats.total, readyCount)}</p>
          )}
          <div className="fac-buttons">
            {phase === 'LOBBY' && (
              <Button
                tone="green"
                className="btn-wide"
                disabled={stats.connected === 0}
                onClick={() => void act('start')}
              >
                {es.buttons.startMatch}
              </Button>
            )}
            {phase === 'PLAYING' && (
              <Button className="btn-small" onClick={() => void act('pause')}>
                {es.buttons.pauseMatch}
              </Button>
            )}
            {phase === 'PAUSED' && (
              <Button tone="green" className="btn-small" onClick={() => void act('resume')}>
                {es.buttons.resumeMatch}
              </Button>
            )}
            {(phase === 'PLAYING' || phase === 'PAUSED') && (
              <Button
                tone="red"
                className="btn-small"
                onClick={() => run('end', es.facilitator.confirmEnd)}
              >
                {es.buttons.endMatch}
              </Button>
            )}
            {phase !== 'LOBBY' && (
              <Button
                tone="ghost"
                className="btn-small"
                onClick={() => run('reset', es.facilitator.confirmNew)}
              >
                {es.buttons.newMatch}
              </Button>
            )}
          </div>
          {phase === 'LOBBY' && <p className="help-note">{es.facilitator.startHint}</p>}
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
                        {p.audit === 'TUTORIAL'
                          ? (es.stages[p.stage] ?? p.stage)
                          : (es.states[p.audit] ?? p.audit)}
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
                      <td>
                        {p.audit === 'PLAYING' || p.audit === 'PAUSED'
                          ? formatClock(p.remainingMs)
                          : '—'}
                      </td>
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
