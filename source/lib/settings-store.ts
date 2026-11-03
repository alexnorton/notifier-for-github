import localStore from './local-store.ts';

export function settingsStore<T extends object>(key: string, defaults: T) {
	async function getAll(): Promise<T> {
		return { ...defaults, ...(await localStore.get<Partial<T>>(key)) };
	}

	async function write(value: T) {
		await localStore.set(key, value);
	}

	return {
		getAll,
		set(value: Partial<T>) {
			return navigator.locks.request(`settings-${key}`, async () =>
				write({ ...(await getAll()), ...value }),
			);
		},
		setAll(value: T) {
			return navigator.locks.request(`settings-${key}`, () => write(value));
		},
	};
}
