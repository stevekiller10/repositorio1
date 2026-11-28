import { Avatar } from '../components/Avatar';
import { Panel } from '../components/ui';
import { es, truncateName } from '../i18n/es';
import { useGame } from '../store/game';

/** S02: sala de espera con los compañeros conectados. */
export function LobbyScreen() {
  const state = useGame((s) => s.state);
  const self = useGame((s) => s.self);
  const players = state?.players ?? [];
  const online = players.filter((p) => p.connected);

  return (
    <div className="screen center-screen">
      <Panel className="lobby-panel">
        <h2 className="screen-title">{es.lobby.title}</h2>
        <p className="waiting">
          {es.lobby.waiting}
          <span className="dots" aria-hidden="true" />
        </p>
        <p className="kicker">{es.lobby.connected(online.length)}</p>
        <ul className="lobby-grid">
          {players.map((p) => (
            <li key={p.id} className={`lobby-player${p.connected ? '' : ' away'}`}>
              <Avatar palette={p.palette} size={3} />
              <span className={p.id === self?.id ? 'me' : ''}>
                {truncateName(p.name, 22)}
                {p.id === self?.id ? ` ${es.lobby.you}` : ''}
                {!p.connected && <em> · {es.lobby.offlineTag}</em>}
              </span>
            </li>
          ))}
        </ul>
        <p className="help-note">{es.context}</p>
      </Panel>
    </div>
  );
}
