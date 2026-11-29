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

const label = (value: Answer | null): string =>
  value === null ? es.noAnswer : es.answersShort[value];

/** Pantalla S08: por caso, tu decisión, el hallazgo que elegiste frente al correcto y los registros. */
export function ResultScreen() {
  const result = useGame((s) => s.result);
  const state = useGame((s) => s.state);
  const closeResult = useGame((s) => s.closeResult);

  if (!result) return null;
  const practice = result.kind === 'practice';
  const incident = result.kind === 'incident';
  const title = practice
    ? es.result.practiceTitle
    : incident
      ? es.result.incidentTitle
      : es.result.title;
  const ended = state?.state === 'ENDED';
  const levelName = result.levelAfter > result.levelBefore ? es.levels[result.levelAfter] : null;
  const hasReasoning = !practice && !incident;

  return (
    <div className="screen result-screen">
      <header className="panel result-top">
        <div className="task-title">
          <DeptChip dept={result.department} />
          <span className="task-name">{title}</span>
        </div>
        <span className="result-ctrl">{result.controlIds.join(' · ')}</span>
        <Button className="btn-wide" onClick={closeResult} autoFocus>
          {practice ? es.buttons.ready : es.buttons.continue}
        </Button>
      </header>

      <div className="result-body">
        <ul className="panel result-list" aria-label={title}>
          {result.items.map((item, i) => (
            <li key={item.evidenceId} className={`result-item ${item.correct ? 'ok' : 'bad'}`}>
              <div className="result-mark" aria-hidden="true">
                <AnswerIcon answer={item.correct ? 'conformidad' : 'no_conformidad'} size={3} />
              </div>
              <div className="result-text">
                <p className="result-evidence">
                  <span className="result-n">{i + 1}.</span> {item.text}
                </p>
                <p className="result-answers">
                  <span>
                    {es.result.yourAnswer}:{' '}
                    <b style={{ color: ANSWER_COLOR[item.given ?? ''] ?? 'var(--color-soft)' }}>
                      {label(item.given)}
                    </b>
                  </span>
                  <span>
                    {es.result.correctAnswer}:{' '}
                    <b style={{ color: ANSWER_COLOR[item.answer] }}>{label(item.answer)}</b>
                  </span>
                  <Chip color={item.correct ? 'var(--color-ok)' : 'var(--color-bad)'}>
                    {item.correct ? es.result.correct : es.result.wrong}
                  </Chip>
                </p>
                <p className="result-why">
                  <b>{es.result.why}:</b> {item.why}
                </p>

                <div className="finding">
                  <p className="kicker">
                    {es.result.yourFinding}{' '}
                    {item.choice !== null && (
                      <Chip color={item.findingOk ? 'var(--color-ok)' : 'var(--color-bad)'}>
                        {item.findingOk ? es.result.findingOk : es.result.findingWrong}
                      </Chip>
                    )}
                  </p>
                  <p className={`finding-text${item.findingOk ? ' model' : ''}`}>
                    {item.choice ?? es.result.noFinding}
                  </p>
                  {!item.findingOk && (
                    <>
                      <p className="kicker">{es.result.correctFinding}</p>
                      <p className="finding-text model">{item.finding}</p>
                      {!item.correct && item.choice !== null && (
                        <p className="help-note">{es.result.findingVoid}</p>
                      )}
                    </>
                  )}
                </div>

                <p className="kicker">{es.result.recordsTitle}</p>
                <ul className="result-records">
                  {item.records.map((r) => (
                    <li key={r.id} className={r.consulted ? 'consulted' : ''}>
                      <b>{r.name}</b>
                      {r.key && <Chip className="chip-cream">{es.result.keyRecord}</Chip>}
                      {r.consulted && <Chip color="var(--color-na)">{es.result.consulted}</Chip>}
                      <span>{r.detail}</span>
                    </li>
                  ))}
                </ul>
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
              {hasReasoning && result.reasoningPoints > 0 && (
                <p className="help-note">
                  {es.result.reasoningPoints(result.reasoningPoints, result.reasoningMax)}
                </p>
              )}
            </>
          )}
          <dl className="stat-list">
            <div>
              <dt>{es.result.precision}</dt>
              <dd>
                {result.correctCount}/{result.total} · {formatPct(result.accuracy)}
              </dd>
            </div>
            {hasReasoning && (
              <div>
                <dt>{es.result.reasoning}</dt>
                <dd>
                  {result.items.filter((i) => i.findingOk).length}/{result.total}
                </dd>
              </div>
            )}
            <div>
              <dt>{es.result.time}</dt>
              <dd>{(result.timeUsedMs / 1000).toFixed(1)} s</dd>
            </div>
          </dl>
          {!practice && !incident && (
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
              {result.incident.joined ? es.result.incidentDone : es.result.incidentLate}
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
