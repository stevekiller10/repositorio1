import { useEffect, useState } from 'react';
import { MapBoard } from '../components/MapBoard';
import { CoveragePanel, IncidentPanel, MatchClock } from '../components/Panels';
import { Avatar } from '../components/Avatar';
import { Panel } from '../components/ui';
import { es, truncateName } from '../i18n/es';
import { useGame } from '../store/game';
import { ReportView } from './ReportView';

interface Info {
  gameName: string;
  joinUrls: string[];
}

function JoinPanel() {
  const state = useGame((s) => s.state);
  const [info, setInfo] = useState<Info | null>(null);
  useEffect(() => {
    fetch('/api/info')
      .then((r) => r.json() as Promise<Info>)
      .then(setInfo)
      .catch(() => setInfo(null));
  }, []);
  const players = state?.players ?? [];
  const url = info?.joinUrls[0];
  return (
    <div className="screen center-screen">
      <div className="proj-join">
        <Panel className="proj-qr">
          <h1 className="logo">{es.gameName}</h1>
          <p className="tagline">{es.tagline}</p>
          <p className="kicker">{es.projection.joinTitle}</p>
          <img className="qr" src="/api/qr.svg" alt={url ?? ''} width={240} height={240} />
          <p className="join-url">{url ?? '…'}</p>
          <p className="help-note">{es.projection.joinText}</p>
        </Panel>
        <Panel className="proj-players">
          <p className="kicker">
            {state?.state === 'TUTORIAL' ? es.projection.tutorial : es.projection.waiting}
          </p>
          <p className="big-count">
            {es.projection.players(players.filter((p) => p.connected).length)}
          </p>
          <ul className="lobby-grid compact">
            {players.map((p) => (
              <li key={p.id} className={`lobby-player${p.connected ? '' : ' away'}`}>
                <Avatar palette={p.palette} size={2} />
                <span>{truncateName(p.name)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

/** S12: proyección en solo lectura (mapa y barras de cobertura, sin respuestas). */
export function ProjectionScreen() {
  const state = useGame((s) => s.state);
  const catalog = useGame((s) => s.catalog);
  const report = useGame((s) => s.report);
  if (!state || !catalog) return null;

  if (state.state === 'ENDED' && report) return <ReportView report={report} showEndReason />;
  if (
    state.state === 'LOBBY' ||
    state.state === 'TUTORIAL' ||
    state.state === 'PRACTICE' ||
    state.state === 'READY'
  ) {
    return <JoinPanel />;
  }

  return (
    <div className="screen map-screen">
      <header className="panel topbar">
        <div className="brand">
          <h1 className="logo small">{es.gameName}</h1>
          <p className="tagline">{es.tagline}</p>
        </div>
        <MatchClock />
        <div className="me-box">
          <span className="points-pill">{es.states[state.state]}</span>
        </div>
      </header>
      <MapBoard state={state} catalog={catalog} selfId={null} currentDept={null} />
      <div className="bottom-row">
        <CoveragePanel state={state} />
        <IncidentPanel state={state} />
      </div>
    </div>
  );
}
