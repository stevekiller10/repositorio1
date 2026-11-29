import { useEffect } from 'react';
import { ANSWERS } from '@auditas/shared';
import type { Answer, PublicEvidence, RecordOpened } from '@auditas/shared';
import { es } from '../i18n/es';
import { AnswerIcon, DocumentIcon } from './Icons';
import { Button } from './ui';

const BOX_CLASS: Record<Answer, string> = {
  conformidad: 'answer-ok',
  no_conformidad: 'answer-bad',
  no_aplica: 'answer-na',
};

interface CaseViewProps {
  evidence: PublicEvidence;
  position: number;
  total: number;
  queryLimit: number;
  opened: RecordOpened[];
  decision: Answer | null;
  choice: string | null;
  locked: boolean;
  last: boolean;
  onDecision: (a: Answer) => void;
  onChoice: (optionId: string) => void;
  onInspect: (recordId: string) => void;
  onNext: () => void;
}

/**
 * Un caso: situación, registros que se pueden solicitar (con límite), decisión y hallazgo elegido
 * entre 4 opciones. Las dos respuestas se califican solas.
 */
export function CaseView({
  evidence,
  position,
  total,
  queryLimit,
  opened,
  decision,
  choice,
  locked,
  last,
  onDecision,
  onChoice,
  onInspect,
  onNext,
}: CaseViewProps) {
  const used = opened.length;
  const left = queryLimit - used;

  // Atajos 1, 2 y 3 para decidir, salvo si hay un campo de texto activo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || locked) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) return;
      const idx = ['1', '2', '3'].indexOf(e.key);
      if (idx >= 0) {
        e.preventDefault();
        onDecision(ANSWERS[idx]!);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [locked, onDecision]);

  return (
    <div className="case">
      <section className="case-situation panel">
        <p className="kicker">{es.task.caseOf(position, total)}</p>
        <p className="case-text">{evidence.text}</p>
      </section>

      <section className="case-records">
        <div className="records-head">
          <p className="kicker">{es.task.investigate}</p>
          <span className={`records-left${left === 0 ? ' none' : ''}`}>
            {es.task.queriesLeft(left, queryLimit)}
          </span>
        </div>
        <div className="records-list">
          {evidence.records.map((r) => {
            const open = opened.find((o) => o.id === r.id);
            if (open) {
              return (
                <article key={r.id} className="record-card panel-dark">
                  <p className="record-name">
                    <DocumentIcon size={2} /> {open.name}
                  </p>
                  <p className="record-detail">{open.detail}</p>
                </article>
              );
            }
            return (
              <button
                key={r.id}
                type="button"
                className="record-btn"
                disabled={locked || left <= 0}
                onClick={() => onInspect(r.id)}
              >
                <DocumentIcon size={2} />
                <span>{r.name}</span>
                <em>{es.task.request}</em>
              </button>
            );
          })}
        </div>
      </section>

      <section className="case-decide">
        <p className="kicker">{es.task.decide}</p>
        <div className="answers">
          {ANSWERS.map((a, i) => (
            <button
              key={a}
              type="button"
              className={`answer-box ${BOX_CLASS[a]}${decision === a ? ' chosen' : ''}`}
              aria-pressed={decision === a}
              disabled={locked}
              onClick={() => onDecision(a)}
            >
              <AnswerIcon answer={a} size={4} />
              <span className="answer-name">{es.answers[a]}</span>
              <span className="answer-key">{es.key(i + 1)}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="case-note">
        <p className="kicker" id="case-options-label">
          {es.task.chooseFinding}
        </p>
        <div className="options" role="radiogroup" aria-labelledby="case-options-label">
          {evidence.options.map((o, i) => (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={choice === o.id}
              className={`option-btn${choice === o.id ? ' chosen' : ''}`}
              disabled={locked}
              onClick={() => onChoice(o.id)}
            >
              <span className="option-letter" aria-hidden="true">
                {'ABCD'[i]}
              </span>
              <span>{o.text}</span>
            </button>
          ))}
        </div>
        <div className="note-foot">
          <span className="note-count">{es.task.needBoth}</span>
          <Button disabled={locked || decision === null || choice === null} onClick={onNext}>
            {last ? es.task.submitTask : es.task.nextCase}
          </Button>
        </div>
      </section>
    </div>
  );
}
