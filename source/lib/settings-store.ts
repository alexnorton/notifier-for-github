import localStore from './local-store.ts';

export function settingsStore<T extends object>(key: string, defaults: T) {
	async function getAll(): Promise<T> {
		return { ...defaults, ...(await localStore.get<Partial<T>>(key)) };
	}

	return {
		getAll,
		set(value: Partial<T>) {
			return navigator.locks.request(`settings-${key}`, async () =>
				localStore.set(key, { ...(await getAll()), ...value }),
			);
		},
		setAll(value: T) {
			return navigator.locks.request(`settings-${key}`, () => localStore.set(key, value));
		},
	};
}
