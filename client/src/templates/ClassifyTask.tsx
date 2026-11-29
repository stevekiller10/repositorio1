import { useEffect, useRef, useState } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core';
import type { Answer } from '@auditas/shared';
import { DocumentIcon, AnswerIcon } from '../components/Icons';
import { useStageScale } from '../components/Stage';
import { es } from '../i18n/es';
import type { TemplateProps } from './types';

const BOX_CLASS: Record<Answer, string> = {
  conformidad: 'answer-ok',
  no_conformidad: 'answer-bad',
  no_aplica: 'answer-na',
};

function EvidenceCard({
  text,
  position,
  locked,
  origin,
}: {
  text: string;
  position: number;
  locked: boolean;
  origin: string;
}) {
  const scale = useStageScale();
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: 'evidence',
    disabled: locked,
  });
  // El escenario está escalado con transform: se corrige el desplazamiento del arrastre.
  const style = transform
    ? {
        transform: `translate3d(${transform.x / scale}px, ${transform.y / scale}px, 0) scale(0.4)`,
        transformOrigin: origin,
      }
    : undefined;
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`evidence-card panel${isDragging ? ' dragging' : ''}`}
      {...attributes}
      {...listeners}
    >
      <div className="evidence-icon">
        <DocumentIcon size={7} />
      </div>
      <div className="evidence-body">
        <p className="evidence-kicker">{es.task.evidence(position)}</p>
        <p className="evidence-text">{text}</p>
      </div>
    </div>
  );
}

function AnswerBox({
  answer,
  index,
  locked,
  onPick,
}: {
  answer: Answer;
  index: number;
  locked: boolean;
  onPick: (a: Answer) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `cat:${answer}`, disabled: locked });
  return (
    <button
      type="button"
      ref={setNodeRef}
      className={`answer-box ${BOX_CLASS[answer]}${isOver ? ' over' : ''}`}
      disabled={locked}
      onClick={() => onPick(answer)}
    >
      <AnswerIcon answer={answer} size={5} />
      <span className="answer-name">{es.answers[answer]}</span>
      <span className="answer-key">{es.key(index + 1)}</span>
    </button>
  );
}

export function ClassifyTask({ instance, evidence, position, locked, onAnswer }: TemplateProps) {
  const categories = (instance.categories ?? [
    'conformidad',
    'no_conformidad',
    'no_aplica',
  ]) as Answer[];
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor),
  );

  // Referencia al último valor para que el listener de teclado no quede viejo.
  const stateRef = useRef({ locked, categories, onAnswer });
  stateRef.current = { locked, categories, onAnswer };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const idx = ['1', '2', '3'].indexOf(e.key);
      const { locked: lk, categories: cats, onAnswer: answer } = stateRef.current;
      if (idx < 0 || lk || !cats[idx]) return;
      e.preventDefault();
      answer(cats[idx]!);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const scale = useStageScale();
  const [origin, setOrigin] = useState('50% 50%');
  // La tarjeta se encoge alrededor del punto donde se agarró, para no tapar las casillas.
  const onDragStart = (e: DragStartEvent) => {
    const ev = e.activatorEvent as PointerEvent;
    const rect = e.active.rect.current.initial;
    if (rect && typeof ev.clientX === 'number') {
      setOrigin(`${(ev.clientX - rect.left) / scale}px ${(ev.clientY - rect.top) / scale}px`);
    } else setOrigin('50% 50%');
  };

  const onDragEnd = (e: DragEndEvent) => {
    const id = e.over?.id;
    if (typeof id === 'string' && id.startsWith('cat:') && !locked) onAnswer(id.slice(4));
  };

  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd}>
      <div className="template classify" key={evidence.id}>
        <div className="evidence-stage">
          <EvidenceCard text={evidence.text} position={position} locked={locked} origin={origin} />
        </div>
        <p className="drag-hint">{es.task.dragHint}</p>
        <div className="answers">
          {categories.map((c, i) => (
            <AnswerBox key={c} answer={c} index={i} locked={locked} onPick={onAnswer} />
          ))}
        </div>
      </div>
    </DndContext>
  );
}
