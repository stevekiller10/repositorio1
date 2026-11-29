import { useCallback, useEffect, useRef, useState } from 'react';
import { TIMER_WARNING_SEC } from '@auditas/shared';
import type { Answer } from '@auditas/shared';
import { sfx } from '../audio/sfx';
import { CaseView } from '../components/CaseView';
import { Chip, CoverageBar, DeptChip, deptColor } from '../components/ui';
import { useNow } from '../hooks/useNow';
import { es, formatClock, formatPct } from '../i18n/es';
import { useGame } from '../store/game';
import type { SubmittedCase } from '../store/game';

const RETRY_SUBMIT_MS = 1500;

/** Pantalla S07 (tarea) y S04 (práctica): el temporizador y el envío viven aquí. */
export function TaskScreen({ practice }: { practice: boolean }) {
  const instance = useGame((s) => s.instance);
  const instanceAt = useGame((s) => s.instanceAt);
  const catalog = useGame((s) => s.catalog);
  const state = useGame((s) => s.state);
  const busy = useGame((s) => s.busy);
  const opened = useGame((s) => s.opened);
  const submitTask = useGame((s) => s.submitTask);
  const submitPractice = useGame((s) => s.submitPractice);
  const inspectRecord = useGame((s) => s.inspectRecord);

  const [index, setIndex] = useState(0);
  const [decisions, setDecisions] = useState<Record<string, Answer>>({});
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [locked, setLocked] = useState(false);
  const submitted = useRef(false);
  const lastTick = useRef<number | null>(null);
  const liveNow = useNow(100);
  const [frozenAt, setFrozenAt] = useState<number | null>(null);
  const paused = state?.state === 'PAUSED';

  useEffect(() => {
    setFrozenAt(paused ? Date.now() : null);
  }, [paused]);

  // Tarea nueva: se reinicia todo el estado local.
  const instanceId = instance?.instanceId;
  useEffect(() => {
    setIndex(0);
    setDecisions({});
    setChoices({});
    setLocked(false);
    submitted.current = false;
    lastTick.current = null;
  }, [instanceId]);

  const submit = useCallback(
    (d: Record<string, Answer>, c: Record<string, string>) => {
      if (submitted.current || !instance) return;
      submitted.current = true;
      setLocked(true);
      const payload: SubmittedCase[] = instance.evidences.map((e) => ({
        evidenceId: e.id,
        given: d[e.id] ?? null,
        choice: c[e.id] ?? null,
      }));
      const id = instance.instanceId;
      // Si falla por la red, se reintenta mientras la tarea siga abierta.
      const attempt = async (): Promise<void> => {
        const settled = await (practice ? submitPractice(payload) : submitTask(payload));
        if (!settled && useGame.getState().instance?.instanceId === id) {
          setTimeout(() => void attempt(), RETRY_SUBMIT_MS);
        }
      };
      void attempt();
    },
    [instance, practice, submitPractice, submitTask],
  );

  const deadline = instance ? instanceAt + instance.remainingMs : 0;
  // En pausa el contador se queda quieto en el valor que tenía.
  const now = paused ? (frozenAt ?? liveNow) : liveNow;
  const remaining = instance ? Math.max(0, deadline - now) : 0;
  const remainingSec = Math.ceil(remaining / 1000);

  // Se acabó el tiempo: se envía lo respondido hasta ahora.
  useEffect(() => {
    if (instance && !paused && remaining <= 0) submit(decisions, choices);
  }, [instance, paused, remaining, decisions, choices, submit]);

  // Tictac discreto en los últimos segundos.
  useEffect(() => {
    if (!instance || paused) return;
    if (
      remainingSec > 0 &&
      remainingSec <= TIMER_WARNING_SEC &&
      lastTick.current !== remainingSec
    ) {
      lastTick.current = remainingSec;
      sfx('tick');
    }
  }, [instance, paused, remainingSec]);

  if (!instance || !catalog) return null;

  const total = instance.evidences.length;
  const evidence = instance.evidences[Math.min(index, total - 1)]!;
  const dept = instance.department;
  const control = catalog.controls.find((c) => c.id === instance.controlIds[0]);
  const isIncident = instance.kind === 'incident';
  const warn = remainingSec > 0 && remainingSec <= TIMER_WARNING_SEC;
  const fraction = instance.durationMs > 0 ? remaining / instance.durationMs : 0;
  const last = index + 1 >= total;

  const onNext = () => {
    if (locked || submitted.current || !(evidence.id in decisions) || !(evidence.id in choices))
      return;
    sfx('answer');
    if (last) submit(decisions, choices);
    else setIndex(index + 1);
  };

  const deptCoverage = state?.coverage.byDept[dept] ?? 0;

  return (
    <div className="screen task-screen">
      <header className="panel task-top">
        <div className="task-title">
          {isIncident ? (
            <Chip color="var(--color-time)">{es.task.incidentBadge}</Chip>
          ) : (
            <DeptChip dept={dept} />
          )}
          <span className="task-name">{instance.title}</span>
        </div>
        <div
          className={`timer panel-dark${warn ? ' warn' : ''}`}
          role="timer"
          aria-label={formatClock(remaining)}
        >
          <span className="timer-digits">{formatClock(remaining)}</span>
          <span className="timer-track" aria-hidden="true">
            <span className="timer-fill" style={{ width: `${Math.round(fraction * 100)}%` }} />
          </span>
        </div>
        <div className="task-progress">
          <span>{es.task.caseOf(Math.min(index + 1, total), total)}</span>
          <span className="progress-squares" aria-hidden="true">
            {instance.evidences.map((e, i) => (
              <i key={e.id} className={i < index ? 'done' : i === index ? 'current' : ''} />
            ))}
          </span>
          <Chip className="chip-cream">
            {practice ? es.tutorial.practiceTag : es.task.oneAttempt}
          </Chip>
        </div>
      </header>

      <div className="task-body">
        <aside className="panel task-help">
          <p className="kicker">{es.task.control}</p>
          <p className="control-id" style={{ color: deptColor(dept) }}>
            {instance.controlIds[0]}
          </p>
          <p className="control-title">{control?.title}</p>
          <hr className="rule" />
          {control && (
            <>
              <p className="kicker">{es.task.whatAuditorLooks}</p>
              <p className="help-text">{control.summary}</p>
              <p className="kicker">{es.task.method}</p>
              <span className="chip-outline">{control.method}</span>
            </>
          )}
          {instance.npcLine && <p className="help-note">{instance.npcLine}</p>}
        </aside>

        <main className="task-main">
          <CaseView
            key={evidence.id}
            evidence={evidence}
            position={index + 1}
            total={total}
            queryLimit={instance.queryLimit}
            opened={opened[evidence.id] ?? []}
            decision={decisions[evidence.id] ?? null}
            choice={choices[evidence.id] ?? null}
            locked={locked || busy}
            last={last}
            onDecision={(a) => setDecisions((d) => ({ ...d, [evidence.id]: a }))}
            onChoice={(id) => setChoices((c) => ({ ...c, [evidence.id]: id }))}
            onInspect={(recordId) => void inspectRecord(evidence.id, recordId)}
            onNext={onNext}
          />
          {busy && (
            <p className="grading" role="status">
              {es.task.grading}
            </p>
          )}
        </main>
      </div>

      <footer className="panel task-foot">
        {practice || isIncident ? (
          <span className="foot-note">
            {practice ? es.tutorial.practiceTag : es.map.incidentTitle}
          </span>
        ) : (
          <>
            <span className="foot-label">{es.task.coverageOf(es.departments[dept].short)}</span>
            <CoverageBar
              value={deptCoverage}
              color={deptColor(dept)}
              blocks={16}
              className="foot-bar"
              label={es.departments[dept].name}
            />
            <span className="foot-pct" style={{ color: deptColor(dept) }}>
              {formatPct(deptCoverage)}
            </span>
            <span className="foot-note">{es.task.coverageHint}</span>
          </>
        )}
      </footer>
    </div>
  );
}
