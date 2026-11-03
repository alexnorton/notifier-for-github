import { afterEach, beforeEach, mock } from 'node:test';

export const local: Record<string, unknown> = {};
export const permissions = new Set<string>();

function event() {
	const listeners = new Set<(...args: unknown[]) => unknown>();
	return {
		addListener: mock.fn((listener: (...args: unknown[]) => unknown) => {
			listeners.add(listener);
		}),
		removeListener: mock.fn((listener: (...args: unknown[]) => unknown) => {
			listeners.delete(listener);
		}),
		hasListener: (listener: (...args: unknown[]) => unknown) => listeners.has(listener),
		emit: (...args: unknown[]) => Promise.all([...listeners].map((listener) => listener(...args))),
	};
}

function storage(stored: Record<string, unknown>) {
	return {
		get: mock.fn(async (key: string | null) =>
			structuredClone(key === null ? stored : { [key]: stored[key] }),
		),
		set: mock.fn(async (values: Record<string, unknown>) => {
			Object.assign(stored, structuredClone(values));
		}),
		remove: mock.fn(async (keys: string | string[]) => {
			for (const key of Array.isArray(keys) ? keys : [keys]) delete stored[key];
		}),
		clear: mock.fn(async () => {
			for (const key of Object.keys(stored)) delete stored[key];
		}),
	};
}

export const extension = {
	storage: { local: storage(local), onChanged: event() },
	permissions: {
		contains: mock.fn(async ({ permissions: requested }: { permissions: string[] }) =>
			requested.every((name) => permissions.has(name)),
		),
		request: mock.fn(async (_request: unknown) => true),
		onAdded: event(),
	},
	runtime: {
		getURL: mock.fn((path: string) => `moz-extension://test/${path}`),
		sendMessage: mock.fn(async (_message: unknown) => {}),
		openOptionsPage: mock.fn(async () => {}),
		onInstalled: event(),
		onMessage: event(),
		onStartup: event(),
	},
	tabs: {
		query: mock.fn(async (_query: unknown): Promise<browser.tabs.Tab[]> => []),
		create: mock.fn(async (options: { url: string }) => ({ id: 1, ...options })),
		update: mock.fn(async (id: number, options: unknown) => ({ id, ...(options as object) })),
		onUpdated: event(),
	},
	notifications: {
		create: mock.fn(async (id: string, _options: unknown) => id),
		clear: mock.fn(async (_id: string) => true),
		getAll: mock.fn(async (): Promise<Record<string, unknown>> => ({})),
		onClicked: event(),
	},
	action: {
		setBadgeText: mock.fn(),
		setBadgeBackgroundColor: mock.fn(),
		setTitle: mock.fn(),
		onClicked: event(),
	},
	alarms: {
		create: mock.fn(async (_name: string, _options: unknown) => {}),
		clear: mock.fn(async (_name: string) => true),
		onAlarm: event(),
	},
};
Object.defineProperty(globalThis, 'browser', { value: extension, configurable: true });
// Node 26 provides the same Web Locks API used by Firefox.
Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });

export const audioPlayed = mock.fn(async () => {});
export const audioCreated = mock.fn((_source: string) => {});
Object.defineProperty(globalThis, 'Audio', {
	configurable: true,
	value: class {
		constructor(source: string) {
			audioCreated(source);
		}
		play = audioPlayed;
	},
});

function resetCalls(object: object) {
	for (const value of Object.values(object)) {
		if (typeof value === 'function') {
			const context = (value as unknown as { mock: { resetCalls(): void; restore(): void } }).mock;
			if (!context) continue;
			context.restore();
			context.resetCalls();
		} else if (typeof value === 'object' && value) resetCalls(value);
	}
}
const originalFetch = globalThis.fetch;
beforeEach(() => {
	resetCalls(extension);
	resetCalls({ audioPlayed, audioCreated });
	for (const key of Object.keys(local)) delete local[key];
	permissions.clear();
	permissions.add('notifications');
	permissions.add('tabs');
});
afterEach(() => {
	mock.restoreAll();
	globalThis.fetch = originalFetch;
});

export function json(body: unknown, headers: Record<string, string> = {}, status = 200) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json', ...headers },
	});
}

export function fetchResponses(...responses: Response[]) {
	return mock.method(
		globalThis,
		'fetch',
		async (_url: string | URL | Request, _options?: RequestInit) => {
			const response = responses.shift();
			if (!response) throw new Error('Unexpected fetch');
			return response;
		},
	);
}
