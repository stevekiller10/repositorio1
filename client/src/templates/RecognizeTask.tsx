import { useEffect, useRef } from 'react';
import { DocumentIcon } from '../components/Icons';
import { es } from '../i18n/es';
import type { TemplateProps } from './types';

export function RecognizeTask({ evidence, position, controls, locked, onAnswer }: TemplateProps) {
  const options = evidence.options ?? [];
  const ref = useRef({ locked, options, onAnswer });
  ref.current = { locked, options, onAnswer };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const idx = ['1', '2', '3', '4'].indexOf(e.key);
      const { locked: lk, options: opts, onAnswer: answer } = ref.current;
      if (idx < 0 || lk || !opts[idx]) return;
      e.preventDefault();
      answer(opts[idx]!);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="template recognize" key={evidence.id}>
      <div className="evidence-stage">
        <div className="evidence-card panel">
          <div className="evidence-icon">
            <DocumentIcon size={7} />
          </div>
          <div className="evidence-body">
            <p className="evidence-kicker">{es.task.evidence(position)}</p>
            <p className="evidence-text">{evidence.text}</p>
          </div>
        </div>
      </div>
      <p className="drag-hint">{es.task.recognizeHint}</p>
      <div className="options">
        {options.map((id, i) => {
          const control = controls.find((c) => c.id === id);
          return (
            <button
              key={id}
              type="button"
              className="option-btn"
              disabled={locked}
              onClick={() => onAnswer(id)}
            >
              <span className="option-id">{id}</span>
              <span className="option-title">{control?.title ?? id}</span>
              <span className="answer-key">{es.key(i + 1)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
