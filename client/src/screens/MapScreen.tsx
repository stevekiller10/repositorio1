import { INCIDENT_DEPARTMENT } from '@auditas/shared';
import { Avatar } from '../components/Avatar';
import { MapBoard } from '../components/MapBoard';
import { RankingPanel } from '../components/Ranking';
import { CoveragePanel, IncidentPanel, MatchClock } from '../components/Panels';
import { Button, Chip, Panel, deptColor } from '../components/ui';
import { es, formatPoints } from '../i18n/es';
import { selectMyDepartment, useGame } from '../store/game';

function TaskList() {
  const catalog = useGame((s) => s.catalog);
  const dept = useGame((s) => s.listDept);
  const cards = useGame((s) => s.cards);
  const self = useGame((s) => s.self);
  const busy = useGame((s) => s.busy);
  const requestTask = useGame((s) => s.requestTask);
  const backToMap = useGame((s) => s.backToMap);
  if (!catalog || !dept) return null;

  const def = catalog.departments.find((d) => d.id === dept);
  const npc = catalog.npcs.find((n) => n.id === def?.npcId);
  const color = deptColor(dept);
  const level = self?.level ?? 1;

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={es.tasks.title}>
      <Panel className="tasklist" accent={color}>
        <header className="tasklist-head" style={{ background: color }}>
          <span>{es.departments[dept].name.toUpperCase()}</span>
          <Button tone="ghost" className="btn-small" onClick={backToMap}>
            {es.buttons.backToMap}
          </Button>
        </header>
        {npc && (
          <div className="npc-line">
            <div className="npc-portrait">
              <Avatar palette={npc.palette} size={4} />
              <span style={{ color }}>{npc.name}</span>
            </div>
            <div className="bubble">
              <p className="bubble-role">{npc.role}</p>
              {npc.welcome.map((l) => (
                <p key={l}>{l}</p>
              ))}
            </div>
          </div>
        )}
        <ul className="cards">
          {cards.map((c) => {
            const control = catalog.controls.find((x) => x.id === c.controlIds[0]);
            return (
              <li
                key={c.taskId}
                className={`card panel${c.isIncident ? ' card-incident' : ''}${c.status === 'done' ? ' card-done' : ''}`}
              >
                <div className="card-top">
                  <span
                    className="card-ctrl"
                    style={{ color: c.isIncident ? 'var(--color-time)' : color }}
                  >
                    {c.controlIds.join(' · ')}
                  </span>
                  {c.isIncident ? (
                    <Chip color="var(--color-time)">{es.tasks.incidentTag}</Chip>
                  ) : c.status === 'done' && c.nc ? (
                    <Chip
                      color={
                        c.nc === 'major'
                          ? 'var(--color-bad)'
                          : c.nc === 'minor'
                            ? 'var(--color-time)'
                            : 'var(--color-ok)'
                      }
                    >
                      {es.tasks.ncTags[c.nc]}
                    </Chip>
                  ) : (
                    <Chip className="chip-cream">{es.tasks.caseTag}</Chip>
                  )}
                </div>
                <p className="card-title">{c.title}</p>
                <p className="card-sub">{control?.title ?? ''}</p>
                <div className="card-foot">
                  <span className="card-meta">
                    {c.status === 'done' ? es.tasks.doneLabel : es.tasks.pendingLabel}
                    <br />
                    {c.status === 'done' ? '' : es.levelLabel(es.levels[c.isIncident ? 2 : level])}
                  </span>
                  <Button
                    tone={c.isIncident ? 'amber' : 'ghost'}
                    className="btn-small"
                    disabled={busy || c.status !== 'available'}
                    onClick={() => void requestTask(c.taskId)}
                  >
                    {c.status === 'done' ? es.tasks.doneBtn : es.tasks.doBtn}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      </Panel>
    </div>
  );
}

/** S05: mapa de SERRANEXO con barra superior, departamentos, cobertura e incidentes. */
export function MapScreen() {
  const state = useGame((s) => s.state);
  const catalog = useGame((s) => s.catalog);
  const self = useGame((s) => s.self);
  const view = useGame((s) => s.view);
  const busy = useGame((s) => s.busy);
  const myDept = useGame(selectMyDepartment);
  const enterDepartment = useGame((s) => s.enterDepartment);
  const endAudit = useGame((s) => s.endAudit);
  if (!state || !catalog || !self) return null;

  const incident = state.incident;
  const joined = incident ? self.joinedIncidentIds.includes(incident.id) : false;

  return (
    <div className="screen map-screen">
      <header className="panel topbar">
        <div className="brand">
          <h1 className="logo small">{es.gameName}</h1>
          <p className="tagline">{es.tagline}</p>
        </div>
        <MatchClock />
        <div className="me-box">
          <div className="me-text">
            <span className="me-name">{self.name}</span>
            <span className="me-sub">
              {es.map.tasksDone(self.tasksCompleted)} · {es.levelLabel(es.levels[self.level])}
            </span>
            <span className="me-sub me-nc">{es.map.nc(self.ncMajor, self.ncMinor)}</span>
          </div>
          <Button
            tone="ghost"
            className="btn-small"
            onClick={() => {
              if (window.confirm(es.map.endConfirm)) void endAudit();
            }}
          >
            {es.buttons.endAudit}
          </Button>
          <span className="points-pill">
            {formatPoints(self.points)} {es.pixels}
          </span>
        </div>
      </header>

      <MapBoard
        state={state}
        catalog={catalog}
        selfId={self.id}
        currentDept={myDept}
        busy={busy}
        onEnter={(d) => void enterDepartment(d)}
      />

      <div className="bottom-row">
        <CoveragePanel state={state} />
        <RankingPanel />
        <IncidentPanel
          state={state}
          joined={joined}
          onGo={() => void enterDepartment(INCIDENT_DEPARTMENT)}
        />
      </div>

      {view === 'tasks' && <TaskList />}
    </div>
  );
}
