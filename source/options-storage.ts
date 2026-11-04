import localStore from './lib/local-store.ts';
import type { Options } from './types.ts';

async function getAll(): Promise<Options> {
	const stored = await localStore.get<Partial<Options>>('options');
	return {
		showDesktopNotif: stored?.showDesktopNotif ?? false,
		onlyParticipating: stored?.onlyParticipating ?? false,
	};
}

export default {
	getAll,
	set(value: Partial<Options>) {
		return navigator.locks.request('settings-options', async () =>
			localStore.set('options', { ...(await getAll()), ...value }),
		);
	},
};
