import { AnswerIcon } from '../components/Icons';
import { Button, Chip, Panel } from '../components/ui';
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

/** Sala de espera: se ve quién está presente hasta que el docente inicia la partida común. */
export function ReadyScreen() {
  const match = useGame((s) => s.match);
  const selfId = useGame((s) => s.self?.id);
  const paused = match?.phase === 'PAUSED';
  const players = match?.players ?? [];
  return (
    <div className="screen center-screen">
      <Panel className="tutorial-panel lobby-panel">
        <p className="kicker">{es.lobby.title}</p>
        <h2 className="screen-title">{es.tutorial.readyTitle}</h2>
        <p className="help-text">{paused ? es.map.pausedText : es.tutorial.readyText}</p>
        <p className="help-note">{es.context}</p>
        <p className="kicker">{es.lobby.inRoom(players.length)}</p>
        <ul className="lobby-list" aria-label={es.lobby.title}>
          {players.map((p) => (
            <li key={p.id} className={p.connected ? '' : 'away'}>
              <span className="lobby-name">
                {p.name}
                {p.id === selfId ? ` (${es.lobby.you})` : ''}
              </span>
              <Chip color={p.ready ? 'var(--color-ok)' : 'var(--color-na)'}>
                {p.ready ? es.lobby.ready : es.lobby.inTutorial}
              </Chip>
            </li>
          ))}
        </ul>
        <p className="help-note" role="status">
          {es.lobby.waitingHost}
        </p>
      </Panel>
    </div>
  );
}

/** La partida terminó sin que esta persona llegara a jugar. */
export function MissedScreen() {
  const newAudit = useGame((s) => s.newAudit);
  return (
    <div className="screen center-screen">
      <Panel className="tutorial-panel">
        <h2 className="screen-title">{es.lobby.ended}</h2>
        <p className="help-text">{es.lobby.endedText}</p>
        <div className="tutorial-nav">
          <span />
          <Button tone="green" onClick={newAudit}>
            {es.buttons.newAudit}
          </Button>
        </div>
      </Panel>
    </div>
  );
}
