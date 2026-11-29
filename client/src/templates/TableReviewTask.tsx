import { useState } from 'react';
import { CrossIcon } from '../components/Icons';
import { es } from '../i18n/es';
import { ConfirmBar } from './ConfirmBar';
import type { TemplateProps } from './types';

/** `table_review`: se revisa una tabla (cuentas, accesos, registros) y se marcan las filas que no cumplen. */
export function TableReviewTask({ evidence, position, locked, onAnswer }: TemplateProps) {
  const table = evidence.table;
  const [flagged, setFlagged] = useState<ReadonlySet<string>>(new Set());
  if (!table) return null;

  const toggle = (id: string) =>
    setFlagged((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const confirm = () => onAnswer([...flagged].sort().join(','));

  return (
    <div className="template table-review">
      <div className="prompt-card panel">
        <p className="evidence-kicker">{es.task.evidence(position)}</p>
        <p className="prompt-text">{evidence.text}</p>
      </div>

      <div className="tr-wrap panel">
        <div className="tr-head" style={{ gridTemplateColumns: gridFor(table.columns.length) }}>
          <span className="tr-flag-col">{es.task.flagColumn}</span>
          {table.columns.map((c) => (
            <span key={c}>{c}</span>
          ))}
        </div>
        <ul className="tr-body">
          {table.rows.map((row) => {
            const on = flagged.has(row.id);
            return (
              <li key={row.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  disabled={locked}
                  className={`tr-row${on ? ' on' : ''}`}
                  style={{ gridTemplateColumns: gridFor(table.columns.length) }}
                  onClick={() => toggle(row.id)}
                >
                  <span className="tr-flag-col">
                    {on ? (
                      <>
                        <CrossIcon size={2} />
                        <b>{es.task.flagged}</b>
                      </>
                    ) : (
                      <i aria-hidden="true" className="tr-box" />
                    )}
                  </span>
                  {row.cells.map((cell, i) => (
                    <span key={i}>{cell}</span>
                  ))}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <ConfirmBar hint={es.task.tableHint} ready locked={locked} onConfirm={confirm} />
    </div>
  );
}

/** Primera columna fija para la marca; el resto se reparte. */
function gridFor(columns: number): string {
  return `118px repeat(${columns}, minmax(0, 1fr))`;
}
