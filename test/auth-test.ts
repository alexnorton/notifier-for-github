import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate as flush } from 'node:timers/promises';
import { disconnect, getAccessToken, saveAuthorization } from '../source/lib/auth.ts';
import type { Authorization } from '../source/types.ts';
import { extension, fetchResponses, json, local } from './fixtures/browser.ts';

const auth = (): Authorization => local.auth as Authorization;

test('missing credentials require connecting without a network request', async () => {
	const fetch = fetchResponses();
	await assert.rejects(getAccessToken(), /missing token/);
	assert.equal(fetch.mock.callCount(), 0);
});

test('non-expiring tokens are read locally', async () => {
	local.auth = { accessToken: 'oauth-token' };
	const fetch = fetchResponses();
	assert.equal(await getAccessToken(), 'oauth-token');
	assert.equal(fetch.mock.callCount(), 0);
});

test('concurrent expired-token requests refresh once and persist rotated local credentials', async () => {
	local.auth = {
		accessToken: 'old',
		refreshToken: 'refresh',
		expiresAt: 1,
		login: 'octocat',
		scope: 'notifications',
	};
	const fetch = fetchResponses(
		json({ access_token: 'new', refresh_token: 'rotated', expires_in: 28800 }),
	);
	assert.deepEqual(await Promise.all([getAccessToken(), getAccessToken()]), ['new', 'new']);
	assert.equal(fetch.mock.callCount(), 1);
	assert.equal(auth().refreshToken, 'rotated');
	assert.equal(auth().login, 'octocat');
	assert.ok((auth().expiresAt || 0) > Date.now());
});

for (const refresh of [{}, { refreshToken: 'expired', refreshExpiresAt: 1 }]) {
	test(`expired access without a usable refresh token requires reconnecting: ${JSON.stringify(refresh)}`, async () => {
		local.auth = { accessToken: 'old', expiresAt: 1, ...refresh };
		await assert.rejects(getAccessToken(), /reconnect/);
	});
}

test('sign-in verifies identity and notification access before saving and clears previous account caches', async () => {
	Object.assign(local, {
		user: {},
		lastModified: 'yesterday',
		'github-notifier-1': {},
		options: { onlyParticipating: true },
	});
	local.repositories = { old: { repo: true } };
	const fetch = fetchResponses(json({ login: 'octocat' }), json([]));
	await saveAuthorization({ access_token: 'oauth-token', scope: 'notifications' });
	assert.equal(auth().login, 'octocat');
	assert.equal(auth().accessToken, 'oauth-token');
	assert.equal(local.user, undefined);
	assert.equal(local.lastModified, undefined);
	assert.equal(local['github-notifier-1'], undefined);
	assert.deepEqual(local.options, { onlyParticipating: true });
	assert.equal(local.repositories, undefined);
	assert.equal(fetch.mock.calls[1].arguments[0], 'https://api.github.com/notifications?per_page=1');
});

test('missing scope or failed verification preserves the previous account', async () => {
	local.auth = { accessToken: 'previous' };
	await assert.rejects(
		saveAuthorization({ access_token: 'new', scope: 'read:user' }),
		/notification access/,
	);
	fetchResponses(json({ login: 'octocat' }), json({}, {}, 403));
	await assert.rejects(
		saveAuthorization({ access_token: 'new', scope: 'repo' }),
		/Notification access failed/,
	);
	assert.equal(auth().accessToken, 'previous');
});

test('cancelling while waiting for credential storage never saves the new token', async () => {
	local.auth = { accessToken: 'previous' };
	let entered = () => {};
	let release = () => {};
	const ready = new Promise<void>((resolve) => {
		entered = resolve;
	});
	const held = navigator.locks.request('github-oauth', () => {
		entered();
		return new Promise<void>((resolve) => {
			release = resolve;
		});
	});
	await ready;
	const controller = new AbortController();
	fetchResponses(json({ login: 'octocat' }), json([]));
	const result = assert.rejects(
		saveAuthorization({ access_token: 'new', scope: 'notifications' }, controller.signal),
		{ name: 'AbortError' },
	);
	await flush();
	controller.abort();
	release();
	await held;
	await result;
	assert.equal(auth().accessToken, 'previous');
});

test('disconnect removes account data and displayed notifications, preserving preferences', async (t) => {
	Object.assign(local, {
		auth: { accessToken: 'oauth-token' },
		user: {},
		lastModified: 'yesterday',
		options: { onlyParticipating: true },
		'github-notifier-1': {},
	});
	local.repositories = {};
	local.options = { onlyParticipating: true };
	t.mock.method(extension.notifications, 'getAll', async () => ({
		'github-notifier-1': {},
		unrelated: {},
	}));
	await disconnect();
	assert.deepEqual(local, {
		options: { onlyParticipating: true },
	});
	assert.deepEqual(extension.notifications.clear.mock.calls.at(-1)?.arguments, [
		'github-notifier-1',
	]);
});
