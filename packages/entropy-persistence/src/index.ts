/**
 * Public entry of @entropy/persistence: the asynchronous browser repository for the shared
 * ENTROPY world. Browser-only (IndexedDB, BroadcastChannel); not a pure package.
 */
export const PERSISTENCE_PACKAGE = '@entropy/persistence';

export {
  createMemoryWorldClient,
  createRepositoryWorldClient,
  reconcileOnFocus,
  type MaybePromise,
  type WorldClient,
  type WorldMode,
  type WorldSnapshot,
} from './client';

export {
  CorruptGenerationError,
  DB_NAME,
  DB_VERSION,
  LOCAL_WORLD_ID,
  openDatabase,
  openWorldRepository,
  REVISION_CHANNEL,
  type ActiveWorld,
  type ChannelLike,
  type GenerationKind,
  type GenerationRecord,
  type RepositoryOptions,
  type RepositoryResult,
  type RevisionNotice,
  type WorldRepository,
} from './repository';
