import { describe, expect, it } from 'vitest';
import { AuthGuard, clientIp, strongPin } from '../src/security';

describe('AuthGuard', () => {
  it('bloquea una IP tras 5 fallos y la libera pasado el tiempo', () => {
    let t = 1000;
    const g = new AuthGuard(() => t);
    for (let i = 0; i < 4; i++) g.failure('1.2.3.4');
    expect(g.lockedFor('1.2.3.4')).toBe(0);
    g.failure('1.2.3.4');
    expect(g.lockedFor('1.2.3.4')).toBeGreaterThan(0);
    expect(g.lockedFor('5.6.7.8')).toBe(0);
    t += 16 * 60_000;
    expect(g.lockedFor('1.2.3.4')).toBe(0);
  });

  it('un acierto borra los fallos acumulados', () => {
    const g = new AuthGuard(() => 0);
    for (let i = 0; i < 4; i++) g.failure('a');
    g.success('a');
    g.failure('a');
    expect(g.lockedFor('a')).toBe(0);
  });
});

describe('clientIp', () => {
  it('solo confía en X-Forwarded-For detrás de un proxy', () => {
    expect(clientIp('10.0.0.1', '9.9.9.9, 10.0.0.1', false)).toBe('10.0.0.1');
    expect(clientIp('10.0.0.1', '9.9.9.9, 10.0.0.1', true)).toBe('9.9.9.9');
    expect(clientIp(undefined, undefined, true)).toBe('desconocida');
  });

  it('quita el puerto que añade Azure App Service', () => {
    expect(clientIp('10.0.0.1', '203.0.113.7:51234', true)).toBe('203.0.113.7');
    expect(clientIp('10.0.0.1', '[2001:db8::1]:443', true)).toBe('2001:db8::1');
    expect(clientIp('10.0.0.1', '2001:db8::1', true)).toBe('2001:db8::1');
  });
});

describe('strongPin', () => {
  it('genera 12 caracteres sin símbolos confusos', () => {
    const pin = strongPin((n) => Math.floor(Math.random() * n));
    expect(pin).toMatch(/^[A-HJ-NP-Z2-9]{12}$/);
  });
});
