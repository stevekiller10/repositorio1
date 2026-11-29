import { useEffect, useState } from 'react';
import { MiniBar, Panel } from '../components/ui';
import { es, formatClock, truncateName } from '../i18n/es';
import { useGame } from '../store/game';

interface Info {
  gameName: string;
  joinUrls: string[];
}

/** S12: proyección en clase: el QR para entrar y el avance de cada estudiante. */
export function ProjectionScreen() {
  const fac = useGame((s) => s.facilitator);
  const catalog = useGame((s) => s.catalog);
  const [info, setInfo] = useState<Info | null>(null);
  useEffect(() => {
    fetch('/api/info')
      .then((r) => r.json() as Promise<Info>)
      .then(setInfo)
      .catch(() => setInfo(null));
  }, []);
  if (!fac || !catalog) return null;

  const url = info?.joinUrls[0];
  const total = catalog.tasks.filter((t) => !t.isIncident && !t.isPractice).length;
  const players = [...fac.players].sort((a, b) => b.points - a.points);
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
            {es.facilitator.phases[fac.phase]} · {formatClock(fac.remainingMs)}
          </p>
          <p className="kicker">
            {players.length === 0
              ? es.projection.waiting
              : es.projection.summary(fac.stats.playing, fac.stats.finished)}
          </p>
          <ul className="proj-progress">
            {players.map((pl) => (
              <li key={pl.id} className={pl.connected || pl.audit === 'ENDED' ? '' : 'away'}>
                <span className="proj-name">{truncateName(pl.name)}</span>
                <MiniBar value={pl.coverage} color="var(--color-ok)" />
                <span className="pct">
                  {pl.tasks}/{total} · {pl.points}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
