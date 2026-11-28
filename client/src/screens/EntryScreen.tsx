import { useState } from 'react';
import type { FormEvent } from 'react';
import { NAME_MAX_LENGTH } from '@auditas/shared';
import { Avatar } from '../components/Avatar';
import { Button, Panel } from '../components/ui';
import { es } from '../i18n/es';
import { useGame } from '../store/game';

/** S01: entrada con el nombre oficial. */
export function EntryScreen() {
  const [name, setName] = useState('');
  const join = useGame((s) => s.join);
  const busy = useGame((s) => s.busy);
  const error = useGame((s) => s.formError);
  const conn = useGame((s) => s.conn);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) void join(name);
  };

  return (
    <div className="screen center-screen">
      <div className="entry-wrap">
        <div className="entry-title">
          <h1 className="logo">{es.gameName}</h1>
          <p className="tagline">{es.tagline}</p>
          <div className="entry-sprites" aria-hidden="true">
            {[0, 1, 2, 3, 4, 5].map((p) => (
              <Avatar key={p} palette={p} size={4} />
            ))}
          </div>
        </div>
        <Panel className="entry-panel">
          <form onSubmit={submit}>
            <label htmlFor="player-name" className="kicker">
              {es.entry.nameLabel}
            </label>
            <input
              id="player-name"
              className="text-input"
              value={name}
              maxLength={NAME_MAX_LENGTH}
              placeholder={es.entry.namePlaceholder}
              autoComplete="off"
              autoFocus
              onChange={(e) => setName(e.target.value)}
            />
            <p className="help-note">{es.entry.hint}</p>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <Button
              type="submit"
              className="btn-wide"
              disabled={busy || conn !== 'online' || !name.trim()}
            >
              {es.buttons.enter}
            </Button>
          </form>
        </Panel>
        <p className="context-line">{es.context}</p>
      </div>
    </div>
  );
}
