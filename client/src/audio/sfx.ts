// Efectos de 8 bits generados con Web Audio: sin archivos, sin licencias y sin internet.
// El audio no arranca hasta el primer gesto del usuario (restricción de los navegadores).

export type SfxName =
  | 'click'
  | 'step'
  | 'answer'
  | 'correct'
  | 'wrong'
  | 'tick'
  | 'alert'
  | 'resolved'
  | 'levelup'
  | 'podium';

const MUTE_KEY = 'auditas.muted';
const MASTER_VOLUME = 0.07; // volumen bajo por defecto

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = readMuted();
const listeners = new Set<(m: boolean) => void>();

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = MASTER_VOLUME;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

// Se desbloquea con el primer clic, toque o tecla.
let unlocked = false;
export function installAudioUnlock(): void {
  if (typeof window === 'undefined') return;
  const unlock = () => {
    unlocked = true;
    ensureContext();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

interface Note {
  f: number;
  d: number;
  t?: number;
  type?: OscillatorType;
  v?: number;
  slideTo?: number;
}

function play(notes: Note[]): void {
  if (muted || !unlocked) return;
  const c = ensureContext();
  if (!c || !master) return;
  const start = c.currentTime + 0.005;
  for (const n of notes) {
    const osc = c.createOscillator();
    const gain = c.createGain();
    const at = start + (n.t ?? 0);
    osc.type = n.type ?? 'square';
    osc.frequency.setValueAtTime(n.f, at);
    if (n.slideTo) osc.frequency.linearRampToValueAtTime(n.slideTo, at + n.d);
    const vol = n.v ?? 1;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(vol, at + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + n.d);
    osc.connect(gain);
    gain.connect(master);
    osc.start(at);
    osc.stop(at + n.d + 0.02);
  }
}

const SOUNDS: Record<SfxName, Note[]> = {
  click: [{ f: 880, d: 0.04, v: 0.6 }],
  step: [
    { f: 220, d: 0.05, type: 'triangle' },
    { f: 262, d: 0.05, t: 0.07, type: 'triangle' },
  ],
  answer: [{ f: 523, d: 0.07, v: 0.7 }],
  correct: [
    { f: 659, d: 0.09 },
    { f: 880, d: 0.14, t: 0.09 },
  ],
  wrong: [
    { f: 247, d: 0.12, type: 'triangle' },
    { f: 185, d: 0.2, t: 0.12, type: 'triangle' },
  ],
  tick: [{ f: 1200, d: 0.025, v: 0.35 }],
  alert: [
    { f: 988, d: 0.12 },
    { f: 988, d: 0.12, t: 0.2 },
  ],
  resolved: [
    { f: 523, d: 0.08 },
    { f: 659, d: 0.08, t: 0.08 },
    { f: 784, d: 0.08, t: 0.16 },
    { f: 1047, d: 0.2, t: 0.24 },
  ],
  levelup: [
    { f: 392, d: 0.07 },
    { f: 440, d: 0.07, t: 0.07 },
    { f: 494, d: 0.07, t: 0.14 },
    { f: 587, d: 0.07, t: 0.21 },
    { f: 659, d: 0.07, t: 0.28 },
    { f: 784, d: 0.18, t: 0.35 },
  ],
  podium: [
    { f: 523, d: 0.14 },
    { f: 523, d: 0.14, t: 0.16 },
    { f: 523, d: 0.14, t: 0.32 },
    { f: 659, d: 0.3, t: 0.48 },
    { f: 784, d: 0.5, t: 0.82 },
  ],
};

export function sfx(name: SfxName): void {
  play(SOUNDS[name]);
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(value: boolean): void {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? '1' : '0');
  } catch {
    /* sin almacenamiento: el estado vive solo en memoria */
  }
  for (const l of listeners) l(muted);
}

export function subscribeMuted(fn: (m: boolean) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
