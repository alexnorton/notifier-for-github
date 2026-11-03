const localStore = {
	async get<T>(key: string): Promise<T | undefined> {
		const result = await browser.storage.local.get(key);
		return result[key] as T | undefined;
	},

	async set(key: string, value: unknown) {
		return browser.storage.local.set({ [key]: value });
	},

	async remove(key: string) {
		return browser.storage.local.remove(key);
	},

	async clear() {
		return browser.storage.local.clear();
	},
};

export default localStore;
