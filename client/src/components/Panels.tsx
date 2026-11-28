import { DEPARTMENT_IDS } from '@auditas/shared';
import type { PublicState } from '@auditas/shared';
import { useIncidentRemaining, useMatchRemaining } from '../hooks/useNow';
import { es, formatClock, formatPct } from '../i18n/es';
import { useGame } from '../store/game';
import { AlertIcon } from './Icons';
import { Button, CoverageBar, MiniBar, Panel, deptColor } from './ui';

/** Reloj de la auditoría con el rótulo "TIEMPO". */
export function MatchClock() {
  const remaining = useMatchRemaining();
  const paused = useGame((s) => s.state?.state === 'PAUSED');
  return (
    <div
      className={`clock panel-dark${paused ? ' paused' : ''}`}
      role="timer"
      aria-label={formatClock(remaining)}
    >
      <span className="clock-label">{es.map.time}</span>
      <span className="clock-digits">{formatClock(remaining)}</span>
    </div>
  );
}

/** Barra total y una barra por departamento, visibles en todo momento. */
export function CoveragePanel({ state }: { state: PublicState }) {
  return (
    <Panel className="coverage-panel">
      <div className="coverage-head">
        <span className="kicker">{es.map.coverage}</span>
        <span className="coverage-total">{formatPct(state.coverage.total)}</span>
      </div>
      <CoverageBar
        value={state.coverage.total}
        blocks={32}
        className="coverage-main"
        label={es.map.coverage}
      />
      <div className="coverage-depts">
        {DEPARTMENT_IDS.map((d) => (
          <div key={d} className="coverage-dept">
            <span>{es.departments[d].short}</span>
            <MiniBar value={state.coverage.byDept[d]} color={deptColor(d)} />
            <span className="pct">{formatPct(state.coverage.byDept[d])}</span>
          </div>
        ))}
      </div>
    </Panel>
  );
}

/** Banner ámbar de incidente (S09) o una pista cuando no hay ninguno. */
export function IncidentPanel({
  state,
  joined,
  onGo,
}: {
  state: PublicState;
  joined?: boolean;
  onGo?: () => void;
}) {
  const remaining = useIncidentRemaining();
  const incident = state.incident;
  if (!incident || remaining === null) {
    return (
      <Panel className="incident-panel idle">
        <p className="kicker">{es.map.noIncident}</p>
        <p className="help-text">{es.map.tip}</p>
      </Panel>
    );
  }
  return (
    <Panel className="incident-panel active" role="alert">
      <div className="incident-icon" aria-hidden="true">
        <AlertIcon size={4} />
      </div>
      <div className="incident-text">
        <p className="incident-title">{es.map.incidentTitle}</p>
        <p>{es.map.incidentText(incident.needed, formatClock(remaining))}</p>
        <div className="incident-row">
          <span className="incident-progress">
            {joined
              ? es.map.incidentJoined
              : es.map.incidentProgress(incident.participants, incident.needed)}
          </span>
          {!joined && onGo && (
            <Button className="btn-small" onClick={onGo}>
              {es.buttons.goToTech}
            </Button>
          )}
        </div>
      </div>
    </Panel>
  );
}
