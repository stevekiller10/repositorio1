import { useEffect } from 'react';
import { Stage } from './components/Stage';
import { Button, ConnectionBanner, MuteButton, ToastLayer } from './components/ui';
import { useNow } from './hooks/useNow';
import { es } from './i18n/es';
import { useGame } from './store/game';
import type { Role } from './store/game';
import { EntryScreen } from './screens/EntryScreen';
import { FacilitatorScreen } from './screens/FacilitatorScreen';
import { MapScreen } from './screens/MapScreen';
import { ProjectionScreen } from './screens/ProjectionScreen';
import { ReportView } from './screens/ReportView';
import { ResultScreen } from './screens/ResultScreen';
import { TaskScreen } from './screens/TaskScreen';
import { MissedScreen, ReadyScreen, TutorialScreen } from './screens/TutorialScreen';

function roleFromPath(): Role {
  const p = window.location.pathname.replace(/\/+$/, '');
  if (p === '/facilitador') return 'facilitator';
  if (p === '/proyeccion') return 'viewer';
  return 'player';
}

function LevelUpToast() {
  const until = useGame((s) => s.levelUpUntil);
  const name = useGame((s) => s.levelUpName);
  const now = useNow(200);
  if (!name || now >= until) return null;
  return (
    <div className="levelup" role="status">
      {es.map.levelUp(name)}
    </div>
  );
}

function PauseOverlay() {
  return (
    <div className="overlay pause-overlay" role="alert">
      <div className="panel pause-box">
        <h2 className="screen-title">{es.map.paused}</h2>
        <p className="help-text">{es.map.pausedText}</p>
      </div>
    </div>
  );
}

function NewAuditButton() {
  const newAudit = useGame((s) => s.newAudit);
  return (
    <Button tone="green" className="btn-small" onClick={newAudit}>
      {es.buttons.newAudit}
    </Button>
  );
}

function PlayerFlow() {
  const self = useGame((s) => s.self);
  const state = useGame((s) => s.state);
  const instance = useGame((s) => s.instance);
  const result = useGame((s) => s.result);
  const view = useGame((s) => s.view);
  const report = useGame((s) => s.report);
  const phase = useGame((s) => s.match?.phase);

  if (!self || !state) return <EntryScreen />;
  // La etapa pública (cambia con la acción del facilitador) manda sobre la copia local.
  const stage = state.players.find((p) => p.id === self.id)?.stage ?? self.stage;

  const resultOpen = result !== null && (view === 'result' || result.kind === 'practice');
  if (state.state === 'ENDED' && !(resultOpen && result?.kind !== 'practice')) {
    return report ? <ReportView report={report} actions={<NewAuditButton />} /> : null;
  }
  if (resultOpen) return <ResultScreen />;
  // El docente cerró la partida y esta persona nunca llegó a jugar.
  if (phase === 'ENDED' && state.state !== 'PLAYING' && state.state !== 'PAUSED') {
    return <MissedScreen />;
  }

  switch (stage) {
    case 'lobby':
    case 'tutorial':
      return <TutorialScreen />;
    case 'practice':
      return instance ? <TaskScreen practice /> : <ReadyScreen />;
    case 'ready':
      return <ReadyScreen />;
    case 'playing':
      if (view === 'task' && instance) return <TaskScreen practice={false} />;
      return <MapScreen />;
  }
}

function Content({ role }: { role: Role }) {
  const paused = useGame((s) => s.state?.state === 'PAUSED');
  const stage = useGame((s) => s.state?.players.find((p) => p.id === s.self?.id)?.stage);
  if (role === 'facilitator') return <FacilitatorScreen />;
  if (role === 'viewer') return <ProjectionScreen />;
  return (
    <>
      <PlayerFlow />
      {paused && stage === 'playing' && <PauseOverlay />}
      <LevelUpToast />
    </>
  );
}

export function App() {
  const role = roleFromPath();
  const init = useGame((s) => s.init);
  useEffect(() => init(role), [init, role]);

  return (
    <Stage>
      <Content role={role} />
      <ConnectionBanner />
      <MuteButton />
      <ToastLayer />
    </Stage>
  );
}
