import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import * as api from '../source/lib/api.ts';
import { getRepositories, listRepositories } from '../source/lib/repositories-service.ts';
import { getUser } from '../source/lib/user-service.ts';
import repositories from '../source/repositories-storage.ts';
import { fetchResponses, json, local } from './fixtures/browser.ts';

beforeEach(() => {
	local.auth = { accessToken: 'oauth-token' };
});

test('fixed public GitHub endpoints and participating notification URLs', async () => {
	local.options = { rootUrl: 'https://enterprise.example' };
	assert.equal(await api.getApiUrl(), 'https://api.github.com');
	assert.equal(await api.getGitHubOrigin(), 'https://github.com');
	assert.equal(await api.getTabUrl(), 'https://github.com/notifications');
	local.options = { onlyParticipating: true };
	assert.equal(await api.getTabUrl(), 'https://github.com/notifications/participating');
});

test('API requests use locally stored OAuth tokens and serialize parameters', async () => {
	const fetch = fetchResponses(json({ ok: true }));
	assert.deepEqual((await api.makeApiRequest('/resource', { page: 2, participating: true })).json, {
		ok: true,
	});
	const [url, options] = fetch.mock.calls[0].arguments;
	assert.equal(url, 'https://api.github.com/resource?page=2&participating=true');
	assert.ok(options);
	assert.equal(new Headers(options.headers).get('Authorization'), 'Bearer oauth-token');
	assert.ok(options?.signal);
});

test('missing credentials fail before a network request', async () => {
	delete local.auth;
	const fetch = fetchResponses();
	await assert.rejects(api.makeApiRequest('/notifications'), /missing token/);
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
		await assert.rejects(api.makeApiRequest('/notifications'), new RegExp(error));
	});
}

test('invalid JSON and network errors have distinct messages', async (t) => {
	t.mock.method(console, 'error', () => {});
	fetchResponses(new Response('invalid'));
	await assert.rejects(api.makeApiRequest('/notifications'), /parse error/);
	t.mock.method(globalThis, 'fetch', async () => {
		throw new Error('offline');
	});
	await assert.rejects(api.makeApiRequest('/notifications'), /network error/);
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
	assert.deepEqual(await api.getNotifications({ lastModified: 'yesterday' }), [
		{ id: '1' },
		{ id: '2' },
	]);
	const url = new URL(String(fetch.mock.calls[1].arguments[0]));
	assert.equal(url.searchParams.get('page'), '2');
	assert.equal(url.searchParams.get('participating'), 'true');
	assert.equal(url.searchParams.get('since'), 'yesterday');
});

test('repository pagination and tree refresh retain saved selections', async () => {
	const list = [{ full_name: 'octocat/one' }, { full_name: 'another/two' }];
	fetchResponses(
		json([list[0]], { Link: '<https://api.github.com/user/subscriptions?page=2>; rel="next"' }),
		json([list[1]]),
	);
	assert.deepEqual(await getRepositories(), list);
	await repositories.setAll({ octocat: { one: true } });
	fetchResponses(json(list));
	assert.deepEqual(await listRepositories(true), {
		octocat: { one: true },
		another: { two: false },
	});
	const fetch = fetchResponses();
	assert.deepEqual(await listRepositories(), { octocat: { one: true }, another: { two: false } });
	assert.equal(fetch.mock.callCount(), 0);
});

test('repository fetch errors are asserted rather than swallowed', async () => {
	fetchResponses(json({}, {}, 403));
	await assert.rejects(listRepositories(true), /forbidden/);
});

test('user identity is cached and explicitly refreshed', async () => {
	const fetch = fetchResponses(json({ login: 'octocat' }), json({ login: 'another' }));
	assert.deepEqual(await getUser(), { login: 'octocat' });
	assert.deepEqual(await getUser(), { login: 'octocat' });
	assert.equal(fetch.mock.callCount(), 1);
	assert.deepEqual(await getUser(true), { login: 'another' });
});
