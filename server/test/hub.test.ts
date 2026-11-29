import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { defaultGameSettings } from '@auditas/shared';
import { loadContent } from '../src/content/loader';
import type { Content } from '../src/content/loader';
import { Hub } from '../src/room/Hub';

let content: Content;
beforeAll(() => {
  content = loadContent(path.resolve(__dirname, '..', '..', 'content')).content!;
});

function makeHub(max = 60, matchSeconds?: number) {
  let t = 1_000_000;
  const settings = defaultGameSettings(matchSeconds);
  settings.maxPlayers = max;
  const hub = new Hub(content, { settings, config: { now: () => t } });
  return { hub, advance: (ms: number) => (t += ms) };
}

/** Entra a la sala de espera y hace la práctica (sin iniciar la partida). */
function enter(hub: Hub, name: string) {
  const res = hub.join(name);
  if (!res.ok) throw new Error(res.error.code);
  const { room, player } = res.data;
  const req = room.practiceRequest(player.id);
  if (!req.ok) throw new Error(req.error.code);
  room.practiceSubmit(player.id, { instanceId: req.data.instanceId, answers: [] });
  return { room, player };
}

describe('Hub: sala de espera y partida común', () => {
  it('cada persona tiene su propia auditoría y espera en la sala', () => {
    const { hub } = makeHub();
    const a = hub.join('Ana');
    const b = hub.join('Beto');
    if (!a.ok || !b.ok) throw new Error('no entraron');
    expect(a.data.room).not.toBe(b.data.room);
    expect(a.data.room.session.state).toBe('TUTORIAL');
    expect(hub.phase).toBe('LOBBY');
    expect(hub.size).toBe(2);
    expect(hub.roomOf(a.data.player.id)).toBe(a.data.room);
    expect(hub.findByToken(b.data.player.token)?.player.name).toBe('Beto');
  });

  it('los nombres repetidos se distinguen entre todas las auditorías', () => {
    const { hub } = makeHub();
    const names = [hub.join('Ana'), hub.join('ana'), hub.join('ANA')].map((r) =>
      r.ok ? r.data.player.name : '',
    );
    expect(new Set(names.map((n) => n.toLowerCase())).size).toBe(3);
    expect(names[1]).toBe('ana (2)');
  });

  it('respeta el máximo de jugadores', () => {
    const { hub } = makeHub(2);
    hub.join('Uno');
    hub.join('Dos');
    const third = hub.join('Tres');
    expect(!third.ok && third.error.code).toBe('ROOM_FULL');
  });

  it('no se puede iniciar sin nadie conectado ni dos veces', () => {
    const { hub } = makeHub();
    expect(hub.startAll().ok).toBe(false);
    enter(hub, 'Ana');
    expect(hub.startAll().ok).toBe(true);
    expect(hub.startAll().ok).toBe(false);
  });

  it('al iniciar, todos empiezan a la vez con el mismo reloj, incluso sin haber terminado la práctica', () => {
    const { hub, advance } = makeHub();
    const a = enter(hub, 'Ana');
    const b = hub.join('Beto');
    if (!b.ok) throw new Error('no entró');
    advance(30_000);
    expect(hub.startAll().ok).toBe(true);
    expect(hub.phase).toBe('PLAYING');
    expect(a.room.session.state).toBe('PLAYING');
    expect(b.data.room.session.state).toBe('PLAYING');
    expect(a.room.session.endsAt).toBe(b.data.room.session.endsAt);
    expect(a.room.matchRemainingMs()).toBe(2_700_000);
  });

  it('el avance de una persona no afecta a la otra', () => {
    const { hub } = makeHub();
    const a = enter(hub, 'Ana');
    const b = enter(hub, 'Beto');
    hub.startAll();
    a.room.enterDepartment(a.player.id, 'seguridad');
    expect(a.room.taskRequest(a.player.id, 'seg-01-gafetes-autoridad').ok).toBe(true);
    b.room.enterDepartment(b.player.id, 'seguridad');
    expect(b.room.cardsFor(b.player.id, 'seguridad').every((c) => c.status === 'available')).toBe(
      true,
    );
    expect(b.room.session.id).not.toBe(a.room.session.id);
  });

  it('pausar y reanudar detienen y reanudan el reloj de todos', () => {
    const { hub, advance } = makeHub();
    const a = enter(hub, 'Ana');
    const b = enter(hub, 'Beto');
    hub.startAll();
    advance(60_000);
    expect(hub.pauseAll().ok).toBe(true);
    expect(hub.phase).toBe('PAUSED');
    const left = hub.remainingMs();
    advance(5 * 60_000);
    hub.tick();
    expect(hub.remainingMs()).toBe(left);
    expect(a.room.session.state).toBe('PAUSED');
    expect(b.room.session.state).toBe('PAUSED');
    expect(hub.resumeAll().ok).toBe(true);
    expect(hub.phase).toBe('PLAYING');
    expect(hub.remainingMs()).toBe(left);
    advance(1_000);
    expect(hub.remainingMs()).toBe(left - 1_000);
    expect(a.room.matchRemainingMs()).toBe(b.room.matchRemainingMs());
  });

  it('quien entra con la partida en marcha juega el tiempo que queda', () => {
    const { hub, advance } = makeHub();
    enter(hub, 'Ana');
    hub.startAll();
    advance(10 * 60_000);
    const late = enter(hub, 'Tarde');
    expect(late.room.session.state).toBe('PLAYING');
    expect(late.room.matchRemainingMs()).toBe(2_700_000 - 10 * 60_000);
    // Los incidentes ya pasados no se repiten para quien llega tarde.
    expect(late.room.session.incidents.length).toBeLessThanOrEqual(2);
  });

  it('al acabarse el tiempo la partida termina para todos', () => {
    const { hub, advance } = makeHub(60, 600);
    const a = enter(hub, 'Ana');
    const b = enter(hub, 'Beto');
    hub.startAll();
    advance(601_000);
    hub.tick();
    expect(a.room.session.state).toBe('ENDED');
    expect(b.room.session.state).toBe('ENDED');
    expect(hub.phase).toBe('ENDED');
    expect(hub.join('Muy tarde').ok).toBe(false);
  });

  it('la configuración nueva se aplica a quienes esperan en la sala', () => {
    const { hub } = makeHub();
    const before = hub.join('Antes');
    if (!before.ok) throw new Error('no entró');
    const next = hub.getSettings();
    next.matchSeconds = 600;
    next.incidents.startsSec = [200];
    hub.updateSettings(next);
    const after = hub.join('Después');
    if (!after.ok) throw new Error('no entró');
    expect(before.data.room.getSettings().matchSeconds).toBe(600);
    expect(before.data.room.session.incidents).toHaveLength(1);
    expect(after.data.room.getSettings().matchSeconds).toBe(600);
    expect(before.data.room.getSettings().maxPlayers).toBe(1);
  });

  it('el docente termina la partida y abre una sala nueva', () => {
    const { hub } = makeHub();
    enter(hub, 'Ana');
    enter(hub, 'Beto');
    hub.join('Todavía en tutorial');
    hub.startAll();
    expect(hub.facilitatorState().stats).toMatchObject({ total: 3, playing: 3, finished: 0 });
    expect(hub.endAll()).toBe(3);
    expect(hub.phase).toBe('ENDED');
    expect(hub.facilitatorState().stats).toMatchObject({ playing: 0, finished: 3 });
    let cleared = 0;
    hub.on('cleared', () => cleared++);
    hub.clear();
    expect(hub.size).toBe(0);
    expect(hub.phase).toBe('LOBBY');
    expect(cleared).toBe(1);
    // Nueva sala: se puede volver a entrar e iniciar.
    enter(hub, 'Ana');
    expect(hub.startAll().ok).toBe(true);
  });

  it('el panel y el marcador listan a cada estudiante', () => {
    const { hub } = makeHub();
    enter(hub, 'Beto');
    hub.join('Ana');
    const rows = hub.facilitatorState().players;
    expect(rows.map((r) => r.name)).toEqual(['Ana', 'Beto']);
    expect(rows.find((r) => r.name === 'Beto')!.stage).toBe('ready');
    expect(rows.find((r) => r.name === 'Ana')!.stage).toBe('tutorial');
    const match = hub.matchInfo();
    expect(match.phase).toBe('LOBBY');
    expect(match.players.find((p) => p.name === 'Beto')!.ready).toBe(true);
    expect(match.players.find((p) => p.name === 'Ana')!.ready).toBe(false);
  });
});
