import { useState } from 'react';
import { CheckIcon } from '../components/Icons';
import { es } from '../i18n/es';
import { ConfirmBar } from './ConfirmBar';
import type { TemplateProps } from './types';

/** `matrix`: une cada situación (fila) con el control (columna) que le corresponde. */
export function MatrixTask({ evidence, position, controls, locked, onAnswer }: TemplateProps) {
  const rows = evidence.rows ?? [];
  const options = evidence.options ?? [];
  const [assigned, setAssigned] = useState<Record<string, string>>({});
  const ready = rows.every((r) => assigned[r.id]);

  const confirm = () => onAnswer(rows.map((r) => `${r.id}:${assigned[r.id]}`).join(';'));

  return (
    <div className="template matrix">
      <div className="prompt-card panel">
        <p className="evidence-kicker">{es.task.evidence(position)}</p>
        <p className="prompt-text">{evidence.text}</p>
      </div>

      <div className="matrix-grid" role="group" aria-label={evidence.text}>
        {rows.map((row) => (
          <div key={row.id} className="matrix-row">
            <p className="matrix-label">{row.label}</p>
            <div className="matrix-options" role="radiogroup" aria-label={row.label}>
              {options.map((id) => {
                const on = assigned[row.id] === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    disabled={locked}
                    className={`matrix-opt${on ? ' on' : ''}`}
                    onClick={() => setAssigned((a) => ({ ...a, [row.id]: id }))}
                  >
                    {on && <CheckIcon size={2} />}
                    <span className="opt-id">{id}</span>
                    <span className="opt-title">
                      {controls.find((c) => c.id === id)?.title ?? id}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <ConfirmBar hint={es.task.matrixHint} ready={ready} locked={locked} onConfirm={confirm} />
    </div>
  );
}
