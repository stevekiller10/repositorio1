import { useEffect, useState } from 'react';
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import type { DepartmentId } from '@auditas/shared';
import { isMuted, setMuted, sfx, subscribeMuted } from '../audio/sfx';
import { es } from '../i18n/es';
import { useGame } from '../store/game';
import { SpeakerIcon } from './Icons';

export function Panel({
  children,
  className = '',
  style,
  accent,
  role,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  accent?: string;
  role?: string;
}) {
  return (
    <section
      className={`panel ${className}`}
      role={role}
      style={{ ...(accent ? { borderColor: accent } : {}), ...style }}
    >
      {children}
    </section>
  );
}

type ButtonTone =
  | 'amber'
  | 'ghost'
  | 'white'
  | 'green'
  | 'red'
  | 'blue'
  | 'tecnologia'
  | 'seguridad'
  | 'operaciones'
  | 'gerencia';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: ButtonTone;
  silent?: boolean;
}

export function Button({
  tone = 'amber',
  silent,
  className = '',
  onClick,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      className={`btn btn-${tone} ${className}`}
      onClick={(e) => {
        if (!silent) sfx('click');
        onClick?.(e);
      }}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Chip({
  children,
  color,
  className = '',
}: {
  children: ReactNode;
  color?: string;
  className?: string;
}) {
  return (
    <span className={`chip ${className}`} style={color ? { background: color } : undefined}>
      {children}
    </span>
  );
}

export function deptColor(dept: DepartmentId): string {
  return `var(--color-${dept})`;
}

export function DeptChip({ dept }: { dept: DepartmentId }) {
  return <Chip color={deptColor(dept)}>{es.departments[dept].name.toUpperCase()}</Chip>;
}

/** Barra de bloques de píxeles. */
export function CoverageBar({
  value,
  color = 'var(--color-ok)',
  blocks = 20,
  className = '',
  label,
}: {
  value: number;
  color?: string;
  blocks?: number;
  className?: string;
  label?: string;
}) {
  const filled = Math.round(Math.min(1, Math.max(0, value)) * blocks);
  return (
    <div
      className={`cov-bar ${className}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
    >
      {Array.from({ length: blocks }, (_, i) => (
        <span
          key={i}
          className={i < filled ? 'cov-block on' : 'cov-block'}
          style={i < filled ? { background: color, animationDelay: `${i * 18}ms` } : undefined}
        />
      ))}
    </div>
  );
}

export function MiniBar({ value, color }: { value: number; color: string }) {
  return (
    <div className="mini-bar" aria-hidden="true">
      <div
        className="mini-fill"
        style={{
          width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`,
          background: color,
        }}
      />
    </div>
  );
}

/** Botón de silencio visible en todas las pantallas (03 §5.3). */
export function MuteButton() {
  const [muted, setLocal] = useState(isMuted);
  useEffect(() => subscribeMuted(setLocal), []);
  return (
    <button
      type="button"
      className="mute-btn"
      aria-pressed={muted}
      aria-label={muted ? es.buttons.unmute : es.buttons.mute}
      title={muted ? es.buttons.unmute : es.buttons.mute}
      onClick={() => {
        setMuted(!muted);
        if (muted) setTimeout(() => sfx('click'), 30);
      }}
    >
      <SpeakerIcon off={muted} />
    </button>
  );
}

export function ConnectionBanner() {
  const conn = useGame((s) => s.conn);
  const kicked = useGame((s) => s.kicked);
  if (kicked) {
    return (
      <div className="conn-banner" role="alert">
        {es.entry.kicked}
      </div>
    );
  }
  if (conn === 'online') return null;
  return (
    <div className="conn-banner" role="status">
      {conn === 'connecting' ? es.entry.connecting : es.entry.offline}
    </div>
  );
}

export function ToastLayer() {
  const toasts = useGame((s) => s.toasts);
  return (
    <div className="toast-layer" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.tone}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}
