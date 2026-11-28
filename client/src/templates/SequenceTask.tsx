import { useState } from 'react';
import { Button } from '../components/ui';
import { es } from '../i18n/es';
import { ConfirmBar } from './ConfirmBar';
import type { TemplateProps } from './types';

/** `sequence`: los pasos de un proceso llegan mezclados y se ordenan pulsándolos en orden. */
export function SequenceTask({ evidence, position, locked, onAnswer }: TemplateProps) {
  const steps = evidence.steps ?? [];
  const [order, setOrder] = useState<string[]>([]);
  const byId = new Map(steps.map((s) => [s.id, s.label]));
  const pool = steps.filter((s) => !order.includes(s.id));
  const ready = order.length === steps.length;

  const place = (id: string) => setOrder((o) => [...o, id]);
  const remove = (id: string) => setOrder((o) => o.filter((x) => x !== id));
  const confirm = () => onAnswer(order.join('>'));

  return (
    <div className="template sequence">
      <div className="prompt-card panel">
        <p className="evidence-kicker">{es.task.evidence(position)}</p>
        <p className="prompt-text">{evidence.text}</p>
      </div>

      <div className="seq-wrap">
        <section className="seq-col" aria-label={es.task.pool}>
          <p className="kicker">{es.task.pool}</p>
          <ul className="seq-list">
            {pool.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  className="seq-step"
                  disabled={locked}
                  onClick={() => place(s.id)}
                >
                  {s.label}
                </button>
              </li>
            ))}
            {pool.length === 0 && <li className="seq-empty">{es.task.allPlaced}</li>}
          </ul>
        </section>

        <section className="seq-col" aria-label={es.task.order}>
          <p className="kicker">{es.task.order}</p>
          <ol className="seq-list">
            {steps.map((_, i) => {
              const id = order[i];
              return (
                <li key={i}>
                  {id ? (
                    <button
                      type="button"
                      className="seq-step placed"
                      disabled={locked}
                      onClick={() => remove(id)}
                      aria-label={`${i + 1}. ${byId.get(id)}. ${es.task.removeStep}`}
                    >
                      <b>{i + 1}</b>
                      <span>{byId.get(id)}</span>
                    </button>
                  ) : (
                    <div className="seq-slot">
                      <b>{i + 1}</b>
                      <span>{es.task.slotEmpty}</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      </div>

      <ConfirmBar
        hint={es.task.sequenceHint}
        ready={ready}
        locked={locked}
        onConfirm={confirm}
        extra={
          <>
            <Button
              tone="ghost"
              className="btn-small"
              disabled={locked || order.length === 0}
              onClick={() => setOrder((o) => o.slice(0, -1))}
            >
              {es.task.undo}
            </Button>
            <Button
              tone="ghost"
              className="btn-small"
              disabled={locked || order.length === 0}
              onClick={() => setOrder([])}
            >
              {es.task.reset}
            </Button>
          </>
        }
      />
    </div>
  );
}
