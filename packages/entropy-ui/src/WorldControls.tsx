import type { WorldClient, WorldSnapshot } from '@entropy/persistence';
import { useState } from 'react';

interface WorldControlsProps {
  readonly client: WorldClient;
  readonly snapshot: WorldSnapshot;
  /** Shown after a lifecycle action finishes or fails. */
  readonly onResult: (kind: 'ok' | 'error', text: string) => void;
  /** True when served by the integrated host, where both realms share one origin. */
  readonly integrated: boolean;
  /** The other realm's name, for the standalone label. */
  readonly otherRealm: string;
}

type Pending = 'reset' | 'empty' | 'decay' | undefined;

function modeLabel(snapshot: WorldSnapshot, integrated: boolean, otherRealm: string): string {
  if (snapshot.mode === 'memory') return 'Session only: this tab, not saved.';
  return integrated
    ? 'Shared world: Clockspire and Gilded Abyss read the same history in this browser.'
    : `Standalone: saved in this browser for this address only. ${otherRealm} on its own port keeps a separate history.`;
}

/**
 * Load Demo is safe to repeat. Reset Demo and Start Empty World replace the active history, so
 * each needs a second, explicit confirmation. Neither deletes the previous history.
 */
export function WorldControls({ client, snapshot, onResult, integrated, otherRealm }: WorldControlsProps) {
  const [pending, setPending] = useState<Pending>();
  const [busy, setBusy] = useState(false);

  async function run(action: () => unknown, done: string) {
    setBusy(true);
    try {
      await action();
      onResult('ok', done);
    } catch (error) {
      onResult('error', `Nothing changed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setBusy(false);
      setPending(undefined);
    }
  }

  const description =
    snapshot.status === 'ready'
      ? snapshot.kind === 'demo'
        ? 'Demo world'
        : snapshot.kind === 'decay-demo'
          ? 'Decay demo world (demo data)'
          : 'Empty world'
      : snapshot.status === 'no-world'
        ? 'No world loaded yet'
        : snapshot.status === 'loading'
          ? 'Opening the world…'
          : 'The world could not be read';

  return (
    <section className="world-controls" aria-labelledby="world-heading">
      <h2 id="world-heading" className="visually-hidden">
        World
      </h2>
      <p className="world-mode">
        <span data-testid="world-kind">{description}</span>. {modeLabel(snapshot, integrated, otherRealm)}
      </p>
      {snapshot.status === 'error' && (
        <p className="message error" role="alert">
          {snapshot.error}
        </p>
      )}
      {pending === undefined ? (
        <div className="world-actions">
          <button type="button" disabled={busy} onClick={() => run(() => client.loadDemo(), 'Demo world opened.')}>
            Load Demo
          </button>
          <button type="button" disabled={busy || snapshot.status !== 'ready'} onClick={() => setPending('reset')}>
            Reset Demo
          </button>
          <button type="button" disabled={busy} onClick={() => setPending('empty')}>
            Start Empty World
          </button>
          <button type="button" disabled={busy} onClick={() => setPending('decay')}>
            Load Decay Demo
          </button>
          <details className="demo-help">
            <summary>Demo controls</summary>
            <ul>
              <li><strong>Load Demo</strong>: a full sample life (tasks, money, subscriptions) to try everything. Reopens it if it is already open.</li>
              <li><strong>Reset Demo</strong>: start the open demo again from its starting point.</li>
              <li><strong>Start Empty World</strong>: no sample data at all.</li>
              <li><strong>Load Decay Demo</strong>: a separate, neglected world; move time forward to watch it decay.</li>
            </ul>
            <p>Sample data, not real. Older worlds are kept, never deleted.</p>
          </details>
        </div>
      ) : (
        <div className="world-confirm" role="group" aria-labelledby="world-confirm-text">
          <p id="world-confirm-text">
            {pending === 'reset'
              ? `Start the ${snapshot.status === 'ready' && snapshot.kind === 'decay-demo' ? 'Decay demo' : 'demo'} again from its starting point? The current history is kept but no longer shown.`
              : pending === 'decay'
                ? 'Open the Decay demo? It is demo data made to show the Decay: slide the Observatory 4 to 13 days ahead. The current history is kept but no longer shown.'
                : 'Start a new empty world? The current history is kept but no longer shown.'}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              pending === 'reset'
                ? snapshot.status === 'ready' && snapshot.kind === 'decay-demo'
                  ? run(() => client.loadDecayDemo(), 'The Decay demo is back at its starting point.')
                  : run(() => client.resetDemo(), 'A fresh demo world is now active.')
                : pending === 'decay'
                  ? run(() => client.loadDecayDemo(), 'The Decay demo (demo data) is now active. Slide the Observatory forward to watch the realm decay.')
                  : run(() => client.startEmptyWorld(), 'A new empty world is now active.')
            }
          >
            {pending === 'reset' ? 'Confirm reset' : pending === 'decay' ? 'Open Decay demo' : 'Confirm empty world'}
          </button>
          <button type="button" disabled={busy} onClick={() => setPending(undefined)}>
            Cancel
          </button>
        </div>
      )}
    </section>
  );
}
