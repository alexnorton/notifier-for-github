import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import * as api from '../source/lib/api.ts';
import { githubApiOrigin, githubOrigin } from '../source/lib/github.ts';
import { fetchResponses, json, local } from './fixtures/browser.ts';

beforeEach(() => {
	local.auth = { accessToken: 'oauth-token' };
});

test('fixed public GitHub endpoints and participating notification URLs', async () => {
	local.options = { rootUrl: 'https://enterprise.example' };
	assert.equal(githubApiOrigin, 'https://api.github.com');
	assert.equal(githubOrigin, 'https://github.com');
	assert.equal(await api.getTabUrl(), 'https://github.com/notifications');
	local.options = { onlyParticipating: true };
	assert.equal(await api.getTabUrl(), 'https://github.com/notifications/participating');
});

test('notification requests use local OAuth tokens and serialize filters', async () => {
	local.options = { onlyParticipating: true };
	const fetch = fetchResponses(json([{ id: '1' }]));
	const since = '2026-01-02T00:00:00Z';
	assert.deepEqual(await api.getNotifications(since), [{ id: '1' }]);
	const [url, options] = fetch.mock.calls[0].arguments;
	const parsed = new URL(String(url));
	assert.equal(parsed.origin + parsed.pathname, 'https://api.github.com/notifications');
	assert.deepEqual(Object.fromEntries(parsed.searchParams), {
		page: '1',
		per_page: '50',
		participating: 'true',
		since,
	});
	assert.ok(options);
	assert.equal(new Headers(options.headers).get('Authorization'), 'Bearer oauth-token');
	assert.ok(options.signal);
});

test('missing credentials fail before a network request', async () => {
	delete local.auth;
	const fetch = fetchResponses();
	await assert.rejects(api.getNotifications(), /missing token/);
	assert.equal(fetch.mock.callCount(), 0);
});

for (const [status, error] of [
	[401, 'reconnect'],
	[403, 'forbidden'],
	[404, 'client error'],
	[500, 'server error'],
] as const) {
	test(`HTTP ${status} reports ${error}`, async () => {
		fetchResponses(json({}, {}, status));
		await assert.rejects(api.getNotifications(), new RegExp(error));
	});
}

test('invalid JSON and network errors have distinct messages', async (t) => {
	t.mock.method(console, 'error', () => {});
	fetchResponses(new Response('invalid'));
	await assert.rejects(api.getNotifications(), /parse error/);
	t.mock.method(globalThis, 'fetch', async () => {
		throw new Error('offline');
	});
	await assert.rejects(api.getNotifications(), /network error/);
});

for (const [body, link, count] of [
	[[], '', 0],
	[[{}], '', 1],
	[[{}], '<https://api.github.com/notifications?page=32>; rel="last"', 32],
] as const) {
	test(`notification count ${count} respects pagination and polling headers`, async () => {
		const headers: Record<string, string> = {
			'X-Poll-Interval': '120',
			'Last-Modified': 'Thu, 01 Jan 1970 00:00:00 GMT',
		};
		if (link) headers.Link = link;
		fetchResponses(json(body, headers));
		assert.deepEqual(await api.getNotificationCount(), {
			count,
			interval: 120,
			lastModified: headers['Last-Modified'],
		});
	});
}

test('notification list follows pages and preserves participation/since filters', async () => {
	local.options = { onlyParticipating: true };
	const fetch = fetchResponses(
		json([{ id: '1' }], {
			Link: '<https://api.github.com/notifications?page=2&per_page=50>; rel="next"',
		}),
		json([{ id: '2' }]),
	);
	assert.deepEqual(await api.getNotifications('yesterday'), [{ id: '1' }, { id: '2' }]);
	const url = new URL(String(fetch.mock.calls[1].arguments[0]));
	assert.equal(url.searchParams.get('page'), '2');
	assert.equal(url.searchParams.get('participating'), 'true');
	assert.equal(url.searchParams.get('since'), 'yesterday');
});
