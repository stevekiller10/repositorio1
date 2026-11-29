import { AnswerIcon } from '../components/Icons';
import { Button, Panel } from '../components/ui';
import { es } from '../i18n/es';
import { useGame } from '../store/game';

/** S03: tres diapositivas con cómo se juega, las 3 respuestas y la puntuación. */
export function TutorialScreen() {
  const step = useGame((s) => s.tutorialStep);
  const setStep = useGame((s) => s.setTutorialStep);
  const startPractice = useGame((s) => s.startPractice);
  const busy = useGame((s) => s.busy);
  const slides = es.tutorial.slides;
  const slide = slides[Math.min(step, slides.length - 1)]!;
  const last = step >= slides.length - 1;

  return (
    <div className="screen center-screen">
      <Panel className="tutorial-panel">
        <p className="kicker">{es.tutorial.slideOf(step + 1, slides.length)}</p>
        <h2 className="screen-title">{slide.title}</h2>
        {step === 1 && (
          <div className="tutorial-answers" aria-hidden="true">
            {(['conformidad', 'no_conformidad', 'no_aplica'] as const).map((a) => (
              <div
                key={a}
                className={`answer-sample ${a === 'conformidad' ? 'answer-ok' : a === 'no_conformidad' ? 'answer-bad' : 'answer-na'}`}
              >
                <AnswerIcon answer={a} size={4} />
                <span>{es.answers[a]}</span>
              </div>
            ))}
          </div>
        )}
        <ul className="tutorial-lines">
          {slide.lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <div className="tutorial-nav">
          <span className="progress-squares" aria-hidden="true">
            {slides.map((_, i) => (
              <i key={i} className={i < step ? 'done' : i === step ? 'current' : ''} />
            ))}
          </span>
          <Button
            disabled={busy}
            autoFocus
            onClick={() => (last ? void startPractice() : setStep(step + 1))}
          >
            {last ? es.buttons.startPractice : es.buttons.next}
          </Button>
        </div>
      </Panel>
    </div>
  );
}

/** Tras la práctica: la persona empieza su auditoría cuando quiera. */
export function ReadyScreen() {
  const start = useGame((s) => s.startAudit);
  const busy = useGame((s) => s.busy);
  return (
    <div className="screen center-screen">
      <Panel className="tutorial-panel">
        <h2 className="screen-title">{es.tutorial.readyTitle}</h2>
        <p className="help-text">{es.tutorial.readyText}</p>
        <p className="help-note">{es.context}</p>
        <div className="tutorial-nav">
          <span />
          <Button tone="green" disabled={busy} autoFocus onClick={() => void start()}>
            {es.buttons.startAudit}
          </Button>
        </div>
      </Panel>
    </div>
  );
}
