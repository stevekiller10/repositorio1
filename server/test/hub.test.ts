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

function makeHub(max = 60) {
  let t = 1_000_000;
  const settings = defaultGameSettings();
  settings.maxPlayers = max;
  const hub = new Hub(content, { settings, config: { now: () => t } });
  return { hub, advance: (ms: number) => (t += ms) };
}

function begin(hub: Hub, name: string) {
  const res = hub.join(name);
  if (!res.ok) throw new Error(res.error.code);
  const { room, player } = res.data;
  const req = room.practiceRequest(player.id);
  if (!req.ok) throw new Error(req.error.code);
  room.practiceSubmit(player.id, { instanceId: req.data.instanceId, answers: [] });
  room.facilitatorAction('start');
  return { room, player };
}

describe('Hub: una auditoría por persona', () => {
  it('cada persona tiene su propia auditoría, en el tutorial al entrar', () => {
    const { hub } = makeHub();
    const a = hub.join('Ana');
    const b = hub.join('Beto');
    if (!a.ok || !b.ok) throw new Error('no entraron');
    expect(a.data.room).not.toBe(b.data.room);
    expect(a.data.room.session.state).toBe('TUTORIAL');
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

  it('respeta el máximo de auditorías simultáneas', () => {
    const { hub } = makeHub(2);
    hub.join('Uno');
    hub.join('Dos');
    const third = hub.join('Tres');
    expect(!third.ok && third.error.code).toBe('ROOM_FULL');
  });

  it('el avance de una persona no afecta a la otra', () => {
    const { hub } = makeHub();
    const a = begin(hub, 'Ana');
    const b = begin(hub, 'Beto');
    a.room.enterDepartment(a.player.id, 'seguridad');
    const req = a.room.taskRequest(a.player.id, 'seg-01-gafetes-autoridad');
    expect(req.ok).toBe(true);
    b.room.enterDepartment(b.player.id, 'seguridad');
    expect(b.room.cardsFor(b.player.id, 'seguridad').every((c) => c.status === 'available')).toBe(
      true,
    );
    expect(a.room.coverage().total).toBe(0);
    expect(b.room.session.id).not.toBe(a.room.session.id);
  });

  it('la configuración nueva solo se aplica a las auditorías que empiezan después', () => {
    const { hub } = makeHub();
    const before = hub.join('Antes');
    if (!before.ok) throw new Error('no entró');
    const next = hub.getSettings();
    next.matchSeconds = 600;
    next.incidents.startsSec = [200];
    hub.updateSettings(next);
    const after = hub.join('Después');
    if (!after.ok) throw new Error('no entró');
    expect(before.data.room.getSettings().matchSeconds).toBe(2700);
    expect(after.data.room.getSettings().matchSeconds).toBe(600);
    expect(after.data.room.session.incidents).toHaveLength(1);
  });

  it('el docente termina las auditorías en curso y borra todo', () => {
    const { hub } = makeHub();
    begin(hub, 'Ana');
    begin(hub, 'Beto');
    hub.join('Todavía en tutorial');
    expect(hub.facilitatorState().stats).toMatchObject({ total: 3, playing: 2, finished: 0 });
    expect(hub.endAll()).toBe(2);
    expect(hub.facilitatorState().stats).toMatchObject({ playing: 0, finished: 2 });
    let cleared = 0;
    hub.on('cleared', () => cleared++);
    hub.clear();
    expect(hub.size).toBe(0);
    expect(cleared).toBe(1);
  });

  it('el panel lista a cada estudiante con su estado', () => {
    const { hub } = makeHub();
    begin(hub, 'Beto');
    hub.join('Ana');
    const rows = hub.facilitatorState().players;
    expect(rows.map((r) => r.name)).toEqual(['Ana', 'Beto']);
    expect(rows.find((r) => r.name === 'Beto')!.audit).toBe('PLAYING');
    expect(rows.find((r) => r.name === 'Ana')!.audit).toBe('TUTORIAL');
  });
});
