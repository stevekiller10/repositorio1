import { useState } from 'react';
import type { ReactNode } from 'react';
import { SETTINGS_LIMITS, defaultGameSettings, gameSettingsSchema } from '@auditas/shared';
import type { GameSettings, Level } from '@auditas/shared';
import { Button } from '../components/ui';
import { es } from '../i18n/es';
import { useGame } from '../store/game';

const L = SETTINGS_LIMITS;
const LEVELS: Level[] = [1, 2, 3];
const toNumber = (raw: string): number => (raw.trim() === '' ? NaN : Number(raw));
const minutes = (sec: number): number => Math.round((sec / 60) * 100) / 100;

function Field({
  id,
  label,
  value,
  onChange,
  disabled,
  min,
  max,
  step = 1,
  unit,
}: {
  id: string;
  label: string;
  value: number;
  onChange: (n: number) => void;
  disabled: boolean;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
}) {
  // Sin valor controlado: así se puede escribir a medias (p. ej. «1.») sin que el campo se reescriba.
  return (
    <div className="set-field">
      <label htmlFor={id}>{label}</label>
      <div className="set-input-wrap">
        <input
          id={id}
          className="text-input set-input"
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          defaultValue={Number.isFinite(value) ? value : ''}
          onChange={(e) => onChange(toNumber(e.target.value))}
        />
        {unit && <span className="set-unit">{unit}</span>}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="set-section">
      <h3 className="kicker">{title}</h3>
      <div className="set-grid">{children}</div>
    </section>
  );
}

/** Configuración de la partida: se edita antes de iniciar la auditoría. */
export function SettingsPanel({
  server,
  editable,
  connected,
}: {
  server: GameSettings;
  editable: boolean;
  connected: number;
}) {
  const save = useGame((s) => s.facilitatorSettings);
  const [draft, setDraft] = useState<GameSettings | null>(null);
  // Cambia al guardar o descartar para volver a pintar los campos con los valores vigentes.
  const [formKey, setFormKey] = useState(0);
  const [busy, setBusy] = useState(false);

  const current = draft ?? server;
  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(server);
  const parsed = gameSettingsSchema.safeParse(current);
  const problem = parsed.success ? null : (parsed.error.issues[0]?.message ?? es.settings.invalid);

  const edit = (fn: (s: GameSettings) => void) =>
    setDraft((prev) => {
      const next = structuredClone(prev ?? server);
      fn(next);
      return next;
    });
  const reload = (next: GameSettings | null) => {
    setDraft(next);
    setFormKey((k) => k + 1);
  };

  const submit = async () => {
    if (!parsed.success || busy) return;
    setBusy(true);
    const okSaved = await save(parsed.data);
    setBusy(false);
    if (okSaved) reload(null);
  };

  const off = !editable;
  const startsText = current.incidents.startsSec.map(minutes).join(', ');
  const target =
    Math.max(1, connected) * (Number.isFinite(current.tasksPerPlayer) ? current.tasksPerPlayer : 0);

  return (
    <div className="settings" key={formKey}>
      {off ? (
        <p className="help-note settings-lock" role="status">
          {es.settings.locked}
        </p>
      ) : (
        <p className="help-note">{es.settings.intro}</p>
      )}

      <Section title={es.settings.match}>
        <Field
          id="set-minutes"
          label={es.settings.duration}
          unit={es.settings.min}
          value={minutes(current.matchSeconds)}
          min={minutes(L.matchSeconds.min)}
          max={minutes(L.matchSeconds.max)}
          step={0.5}
          disabled={off}
          onChange={(n) => edit((s) => (s.matchSeconds = Math.round(n * 60)))}
        />
        <Field
          id="set-max"
          label={es.settings.maxPlayers}
          value={current.maxPlayers}
          min={L.maxPlayers.min}
          max={L.maxPlayers.max}
          disabled={off}
          onChange={(n) => edit((s) => (s.maxPlayers = n))}
        />
        <Field
          id="set-per-player"
          label={es.settings.tasksPerPlayer}
          value={current.tasksPerPlayer}
          min={L.tasksPerPlayer.min}
          max={L.tasksPerPlayer.max}
          disabled={off}
          onChange={(n) => edit((s) => (s.tasksPerPlayer = n))}
        />
      </Section>
      <p className="help-note">{es.settings.targetNote(Math.max(1, connected), target)}</p>

      <Section title={es.settings.levels}>
        {LEVELS.map((lv) => (
          <div className="set-level" key={lv}>
            <span className="set-level-name">{es.settings.level(lv)}</span>
            <Field
              id={`set-n-${lv}`}
              label={es.settings.evidences}
              value={current.levels[lv].n}
              min={L.levelN.min}
              max={L.levelN.max}
              disabled={off}
              onChange={(n) => edit((s) => (s.levels[lv].n = n))}
            />
            <Field
              id={`set-sec-${lv}`}
              label={es.settings.seconds}
              unit={es.settings.sec}
              value={current.levels[lv].seconds}
              min={L.levelSeconds.min}
              max={L.levelSeconds.max}
              disabled={off}
              onChange={(n) => edit((s) => (s.levels[lv].seconds = n))}
            />
          </div>
        ))}
        <Field
          id="set-adv"
          label={es.settings.advanced}
          value={current.levelThresholds.advanced}
          min={L.threshold.min}
          max={L.threshold.max}
          disabled={off}
          onChange={(n) => edit((s) => (s.levelThresholds.advanced = n))}
        />
        <Field
          id="set-crit"
          label={es.settings.critical}
          value={current.levelThresholds.critical}
          min={L.threshold.min}
          max={L.threshold.max}
          disabled={off}
          onChange={(n) => edit((s) => (s.levelThresholds.critical = n))}
        />
      </Section>
      <p className="help-note">{es.settings.levelsNote}</p>

      <Section title={es.settings.incidents}>
        <div className="set-field set-wide">
          <label htmlFor="set-starts">{es.settings.incidentStarts}</label>
          <div className="set-input-wrap">
            <input
              id="set-starts"
              className="text-input set-input"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              disabled={off}
              defaultValue={startsText}
              placeholder={es.settings.noIncidents}
              onChange={(e) =>
                edit((s) => {
                  s.incidents.startsSec = e.target.value
                    .split(/[\s,;]+/)
                    .filter(Boolean)
                    .map((t) => Math.round(Number(t) * 60));
                })
              }
            />
            <span className="set-unit">{es.settings.min}</span>
          </div>
        </div>
        <Field
          id="set-window"
          label={es.settings.window}
          unit={es.settings.sec}
          value={current.incidents.windowSec}
          min={L.windowSec.min}
          max={L.windowSec.max}
          disabled={off}
          onChange={(n) => edit((s) => (s.incidents.windowSec = n))}
        />
        <Field
          id="set-needed"
          label={es.settings.needed}
          value={current.incidents.playersNeeded}
          min={L.playersNeeded.min}
          max={L.playersNeeded.max}
          disabled={off}
          onChange={(n) => edit((s) => (s.incidents.playersNeeded = n))}
        />
        <Field
          id="set-points"
          label={es.settings.points}
          value={current.incidents.points}
          min={L.points.min}
          max={L.points.max}
          disabled={off}
          onChange={(n) => edit((s) => (s.incidents.points = n))}
        />
      </Section>

      {problem && dirty && (
        <p className="form-error" role="alert">
          {problem}
        </p>
      )}
      <div className="set-actions">
        <Button
          tone="green"
          className="btn-small"
          disabled={off || !dirty || !!problem || busy}
          onClick={() => void submit()}
        >
          {es.buttons.saveSettings}
        </Button>
        <Button
          tone="ghost"
          className="btn-small"
          disabled={off || !dirty}
          onClick={() => reload(null)}
        >
          {es.buttons.discard}
        </Button>
        <Button
          tone="ghost"
          className="btn-small"
          disabled={off}
          onClick={() => reload(defaultGameSettings())}
        >
          {es.buttons.defaults}
        </Button>
      </div>
    </div>
  );
}
