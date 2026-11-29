import type { LobbyPlayer } from '@auditas/shared';
import { es, formatPoints, truncateName } from '../i18n/es';
import { useGame } from '../store/game';
import { Panel } from './ui';

const TOP = 5;

/** Marcador de la partida común: los primeros y, si no estás entre ellos, tu lugar. */
export function RankingPanel() {
  const match = useGame((s) => s.match);
  const selfId = useGame((s) => s.self?.id);
  if (!match) return null;

  const played = match.players.filter((p) => p.ready || p.points > 0 || p.tasks > 0 || p.finished);
  const top = played.slice(0, TOP);
  const mine = played.findIndex((p) => p.id === selfId);
  const rows: { p: LobbyPlayer; place: number }[] = top.map((p, i) => ({ p, place: i + 1 }));
  if (mine >= TOP) rows.push({ p: played[mine]!, place: mine + 1 });

  return (
    <Panel className="ranking-panel">
      <p className="kicker">
        {es.lobby.ranking} · {es.lobby.top(TOP)}
      </p>
      <ol className="mini-ranking">
        {rows.map(({ p, place }) => (
          <li key={p.id} className={p.id === selfId ? 'me' : ''}>
            <span className="rk-place">{place}.</span>
            <span className="rk-name">
              {truncateName(p.name, 16)}
              {p.id === selfId ? ` (${es.lobby.you})` : ''}
              {p.finished ? ` · ${es.lobby.finished}` : ''}
            </span>
            <span className="rk-pts">
              {formatPoints(p.points)} {es.lobby.pts}
            </span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
