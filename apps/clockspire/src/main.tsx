import {
  createMemoryWorldClient,
  createRepositoryWorldClient,
  openWorldRepository,
  reconcileOnFocus,
  type WorldClient,
} from '@entropy/persistence';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import '@entropy/ui/ui.css';
import './styles.css';
import './sanctum.css';
import './final-chamber.css';
import '@entropy/ui/world-finish.css';
import { installSoundCues } from '@entropy/ui';

installSoundCues();

const container = document.getElementById('root');
if (!container) throw new Error('Clockspire: #root element is missing from index.html');

/** The integrated host serves this app under /clockspire/, on the same origin as Gilded Abyss. */
const integrated = import.meta.env.BASE_URL !== '/';

function createClient(): WorldClient {
  if (typeof indexedDB === 'undefined') return createMemoryWorldClient();
  const client = createRepositoryWorldClient(
    openWorldRepository({
      indexedDB,
      clock: Date.now,
      newId: () => crypto.randomUUID(),
      openChannel: (name) => (typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel(name)),
    }),
  );
  reconcileOnFocus(client, window);
  return client;
}

createRoot(container).render(
  <StrictMode>
    <App client={createClient()} integrated={integrated} showThreshold={false} />
  </StrictMode>,
);
