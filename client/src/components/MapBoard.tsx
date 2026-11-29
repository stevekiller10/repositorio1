import { DEPARTMENT_IDS, INCIDENT_DEPARTMENT } from '@auditas/shared';
import type { Catalog, DepartmentId, PublicPlayer, PublicState } from '@auditas/shared';
import { es, truncateName } from '../i18n/es';
import { Avatar } from './Avatar';
import { DepartmentScene } from './Scenes';
import { Button, deptColor } from './ui';

interface MapBoardProps {
  state: PublicState;
  catalog: Catalog;
  selfId: string | null;
  currentDept: DepartmentId | null;
  /** Si falta, el mapa es de solo lectura (proyección). */
  onEnter?: (dept: DepartmentId) => void;
  busy?: boolean;
}

const BUTTON_TONE: Record<DepartmentId, DepartmentId> = {
  tecnologia: 'tecnologia',
  seguridad: 'seguridad',
  operaciones: 'operaciones',
  gerencia: 'gerencia',
};

function Crowd({ players, selfId }: { players: PublicPlayer[]; selfId: string | null }) {
  const n = players.length;
  if (n === 0) return null;
  const cols = n <= 4 ? 4 : n <= 10 ? 5 : 6;
  const rows = Math.ceil(n / cols);
  const big = n <= 8;
  return (
    <div
      className="crowd"
      style={{
        gridTemplateColumns: `repeat(${cols}, 1fr)`,
        gridTemplateRows: `repeat(${rows}, 1fr)`,
      }}
    >
      {players.map((p) => {
        const mine = p.id === selfId;
        return (
          <div key={p.id} className={`crowd-cell${p.connected ? '' : ' away'}`}>
            <Avatar palette={p.palette} size={big ? 3 : 2} />
            <span className={`nameplate${mine ? ' me' : ''}`}>
              {truncateName(p.name)}
              {mine ? ` ${es.lobby.you}` : ''}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function MapBoard({ state, catalog, selfId, currentDept, onEnter, busy }: MapBoardProps) {
  const incidentOn = state.incident !== null;
  return (
    <div className="map-board">
      {DEPARTMENT_IDS.map((id) => {
        const def = catalog.departments.find((d) => d.id === id);
        const npc = catalog.npcs.find((n) => n.id === def?.npcId);
        const here = state.players.filter((p) => p.department === id);
        const left = Math.max(0, state.targets[id] - state.completed[id]);
        const color = deptColor(id);
        return (
          <section
            key={id}
            className="dept panel"
            style={{ borderColor: color }}
            aria-label={es.departments[id].name}
          >
            <header className="dept-head" style={{ background: color }}>
              {es.departments[id].name.toUpperCase()}
            </header>
            <div className="dept-room">
              <DepartmentScene dept={id} alert={incidentOn && id === INCIDENT_DEPARTMENT} />
              {incidentOn && id === INCIDENT_DEPARTMENT && (
                <span className="dept-alert" aria-hidden="true">
                  !
                </span>
              )}
              {npc && (
                <div className="npc">
                  <Avatar palette={npc.palette} size={3} />
                  <span className="nameplate npc-name" style={{ color }}>
                    {npc.name}
                  </span>
                </div>
              )}
              <Crowd players={here} selfId={selfId} />
            </div>
            <footer className="dept-foot">
              <span className="dept-left">
                {state.state === 'PLAYING' || state.state === 'PAUSED' || state.state === 'ENDED'
                  ? es.map.remaining(left)
                  : ''}
              </span>
              {onEnter &&
                (currentDept === id ? (
                  <Button
                    tone="white"
                    disabled={busy}
                    className="btn-here"
                    onClick={() => onEnter(id)}
                  >
                    {es.buttons.here}
                  </Button>
                ) : (
                  <Button tone={BUTTON_TONE[id]} disabled={busy} onClick={() => onEnter(id)}>
                    {es.buttons.enter}
                  </Button>
                ))}
            </footer>
          </section>
        );
      })}
    </div>
  );
}
