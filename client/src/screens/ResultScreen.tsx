import type { Answer } from '@auditas/shared';
import { AnswerIcon } from '../components/Icons';
import { Button, Chip, DeptChip } from '../components/ui';
import { es, formatPct, formatPoints } from '../i18n/es';
import { useGame } from '../store/game';

const ANSWER_COLOR: Record<string, string> = {
  conformidad: 'var(--color-ok)',
  no_conformidad: 'var(--color-bad)',
  no_aplica: 'var(--color-na)',
};

function answerLabel(value: string | null, template: string): string {
  if (value === null) return es.noAnswer;
  if (template === 'recognize') return value;
  return es.answersShort[value as Answer] ?? value;
}

/** Pantalla S08: por evidencia, la respuesta del jugador, la correcta y el motivo. */
export function ResultScreen() {
  const result = useGame((s) => s.result);
  const state = useGame((s) => s.state);
  const catalog = useGame((s) => s.catalog);
  const closeResult = useGame((s) => s.closeResult);

  if (!result) return null;
  const practice = result.kind === 'practice';
  const title = practice
    ? es.result.practiceTitle
    : result.kind === 'incident'
      ? es.result.incidentTitle
      : es.result.title;
  const ended = state?.state === 'ENDED';
  const levelName = result.levelAfter > result.levelBefore ? es.levels[result.levelAfter] : null;
  const isRecognize = result.template === 'recognize';

  return (
    <div className="screen result-screen">
      <header className="panel result-top">
        <div className="task-title">
          <DeptChip dept={result.department} />
          <span className="task-name">{title}</span>
        </div>
        <span className="result-ctrl">
          {result.controlIds.length > 3
            ? es.task.severalControls(result.controlIds.length)
            : result.controlIds.join(' · ')}
        </span>
        <Button className="btn-wide" onClick={closeResult} autoFocus>
          {practice ? es.buttons.ready : es.buttons.continue}
        </Button>
      </header>

      <div className="result-body">
        <ul className="panel result-list" aria-label={title}>
          {result.items.map((item, i) => (
            <li key={item.evidenceId} className={`result-item ${item.correct ? 'ok' : 'bad'}`}>
              <div className="result-mark" aria-hidden="true">
                {item.correct ? (
                  <AnswerIcon answer="conformidad" size={3} />
                ) : (
                  <AnswerIcon answer="no_conformidad" size={3} />
                )}
              </div>
              <div className="result-text">
                <p className="result-evidence">
                  <span className="result-n">{i + 1}.</span> {item.text}
                </p>
                <p className="result-answers">
                  <span>
                    {es.result.yourAnswer}:{' '}
                    <b
                      className={item.givenLabel ? 'multi' : undefined}
                      style={{ color: ANSWER_COLOR[item.given ?? ''] ?? 'var(--color-soft)' }}
                    >
                      {item.givenLabel ?? answerLabel(item.given, result.template)}
                    </b>
                  </span>
                  <span>
                    {es.result.correctAnswer}:{' '}
                    <b
                      className={item.answerLabel ? 'multi' : undefined}
                      style={{ color: ANSWER_COLOR[item.answer] ?? 'var(--color-time)' }}
                    >
                      {item.answerLabel ?? answerLabel(item.answer, result.template)}
                    </b>
                  </span>
                  <Chip color={item.correct ? 'var(--color-ok)' : 'var(--color-bad)'}>
                    {item.correct ? es.result.correct : es.result.wrong}
                  </Chip>
                </p>
                <p className="result-why">
                  <b>{es.result.why}:</b> {item.why}
                </p>
                {isRecognize && item.answer && (
                  <p className="result-why">
                    <b>{item.answer}</b> ·{' '}
                    {catalog?.controls.find((c) => c.id === item.answer)?.title}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>

        <aside className="panel result-side">
          {practice ? (
            <p className="help-text">{es.result.practiceNote}</p>
          ) : (
            <>
              <p className="kicker">{es.result.points}</p>
              <p className="big-points">+{formatPoints(result.points)}</p>
            </>
          )}
          <dl className="stat-list">
            <div>
              <dt>{es.result.precision}</dt>
              <dd>
                {result.correctCount}/{result.total} · {formatPct(result.accuracy)}
              </dd>
            </div>
            <div>
              <dt>{es.result.time}</dt>
              <dd>{(result.timeUsedMs / 1000).toFixed(1)} s</dd>
            </div>
          </dl>
          {!practice && (
            <p className="help-note">
              {result.speedBonus ? es.result.speedBonus : es.result.noSpeedBonus}
            </p>
          )}
          {result.nc && (
            <div className={`nc-box nc-${result.nc}`} role="status">
              <p className="kicker">{es.result.ncTitle}</p>
              <p>{es.result.nc[result.nc]}</p>
              {(result.ncPenalty ?? 0) > 0 && <p>{es.result.ncPenalty(result.ncPenalty ?? 0)}</p>}
            </div>
          )}
          {levelName && <p className="level-note">{es.result.levelUp(levelName)}</p>}
          {result.incident && (
            <p className={result.incident.joined ? 'level-note' : 'help-note'}>
              {result.incident.joined
                ? es.result.incidentJoined(result.incident.participants, result.incident.needed)
                : es.result.incidentLate}
            </p>
          )}
          {ended && <p className="help-note">{es.result.gameEnded}</p>}
          {!practice && (
            <p className="total-line">
              {formatPoints(result.totalPoints)} {es.pixels}
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
