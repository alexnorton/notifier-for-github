import { settingsStore } from './lib/settings-store.ts';
import type { Repositories } from './types.ts';

export default settingsStore<Repositories>('repositories', {});
