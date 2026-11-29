import { useState } from 'react';
import { SpotIcon } from '../components/SpotIcon';
import { es } from '../i18n/es';
import { ConfirmBar } from './ConfirmBar';
import type { TemplateProps } from './types';

/** `hotspots`: una escena de oficina con varios objetos; se marcan los que son un problema. */
export function HotspotsTask({ evidence, position, locked, onAnswer }: TemplateProps) {
  const spots = evidence.spots ?? [];
  const [flagged, setFlagged] = useState<ReadonlySet<string>>(new Set());

  const toggle = (id: string) =>
    setFlagged((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const confirm = () => onAnswer([...flagged].sort().join(','));

  return (
    <div className="template hotspots">
      <div className="prompt-card panel">
        <p className="evidence-kicker">{es.task.evidence(position)}</p>
        <p className="prompt-text">{evidence.text}</p>
      </div>

      <ul className={`spot-grid cols-${spots.length > 6 ? 4 : 3}`}>
        {spots.map((spot) => {
          const on = flagged.has(spot.id);
          return (
            <li key={spot.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                disabled={locked}
                className={`spot-tile${on ? ' on' : ''}`}
                onClick={() => toggle(spot.id)}
              >
                {on && <span className="spot-flag">{es.task.flagged}</span>}
                <SpotIcon kind={spot.kind} />
                <span className="spot-name">{spot.name}</span>
                <span className="spot-detail">{spot.detail}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <ConfirmBar hint={es.task.hotspotsHint} ready locked={locked} onConfirm={confirm} />
    </div>
  );
}
