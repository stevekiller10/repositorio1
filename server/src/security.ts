/**
 * Freno a los intentos de PIN por dirección IP. Al exponer el servidor en internet, el límite de
 * 5 intentos por conexión no basta: un atacante puede reconectar y empezar de cero.
 */
export class AuthGuard {
  private fails = new Map<string, { count: number; first: number; until: number }>();

  constructor(
    private readonly now: () => number = Date.now,
    private readonly maxFails = 5,
    private readonly windowMs = 10 * 60_000,
    private readonly lockMs = 15 * 60_000,
  ) {}

  /** Milisegundos que le quedan de bloqueo a esa IP (0 si puede intentar). */
  lockedFor(ip: string): number {
    const rec = this.fails.get(ip);
    if (!rec) return 0;
    const t = this.now();
    if (rec.until > t) return rec.until - t;
    if (t - rec.first > this.windowMs) this.fails.delete(ip);
    return 0;
  }

  failure(ip: string): void {
    const t = this.now();
    let rec = this.fails.get(ip);
    if (!rec || (rec.until <= t && t - rec.first > this.windowMs)) {
      rec = { count: 0, first: t, until: 0 };
    }
    rec.count++;
    if (rec.count >= this.maxFails) {
      rec.until = t + this.lockMs;
      rec.count = 0;
      rec.first = t;
    }
    this.fails.set(ip, rec);
    if (this.fails.size > 5000) this.prune();
  }

  success(ip: string): void {
    this.fails.delete(ip);
  }

  private prune(): void {
    const t = this.now();
    for (const [ip, rec] of this.fails) {
      if (rec.until <= t && t - rec.first > this.windowMs) this.fails.delete(ip);
    }
  }
}

/** Azure App Service envía «IP:puerto» en X-Forwarded-For: sin quitar el puerto, cada conexión parecería una IP distinta. */
function stripPort(addr: string): string {
  const v6 = /^\[([^\]]+)\](?::\d+)?$/.exec(addr);
  if (v6) return v6[1]!;
  const v4 = /^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/.exec(addr);
  return v4 ? v4[1]! : addr;
}

/** IP del cliente. Detrás de un proxy de confianza se usa la primera de X-Forwarded-For. */
export function clientIp(
  remote: string | undefined,
  forwardedFor: string | string[] | undefined,
  trustProxy: boolean,
): string {
  if (trustProxy && forwardedFor) {
    const raw = Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor;
    const first = raw?.split(',')[0]?.trim();
    if (first) return stripPort(first);
  }
  return remote ?? 'desconocida';
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** PIN aleatorio sin caracteres confusos (0/O, 1/I) para cuando el servidor es público. */
export function strongPin(randomInt: (max: number) => number, length = 12): string {
  return Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
}
