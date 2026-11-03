import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate as flush } from 'node:timers/promises';
import delay from '../source/lib/delay.ts';
import { pollDeviceCode, refreshAccessToken, requestDeviceCode } from '../source/lib/oauth.ts';
import { fetchResponses, json } from './fixtures/browser.ts';

const device = { device_code: 'device', user_code: 'ABCD-EFGH', interval: 5, expires_in: 900 };

test('request a device code with a public client ID and notifications scope, without a secret', async () => {
	const fetch = fetchResponses(json(device));
	assert.deepEqual(await requestDeviceCode('client', 'notifications'), device);
	const [url, options] = fetch.mock.calls[0].arguments;
	assert.equal(url, 'https://github.com/login/device/code');
	const params = options?.body as URLSearchParams;
	assert.equal(params.get('client_id'), 'client');
	assert.equal(params.get('scope'), 'notifications');
	assert.equal(params.has('client_secret'), false);
});

test('missing client ID is rejected before any request', async () => {
	const fetch = fetchResponses();
	await assert.rejects(requestDeviceCode('', 'notifications'), /GITHUB_OAUTH_APP_CLIENT_ID/);
	assert.equal(fetch.mock.callCount(), 0);
});

for (const error of ['device_flow_disabled', 'incorrect_client_credentials']) {
	test(`device-code error: ${error}`, async () => {
		fetchResponses(json({ error }));
		await assert.rejects(requestDeviceCode('client', 'notifications'));
	});
}

test('malformed device-code and HTTP failures are rejected', async () => {
	fetchResponses(json({ device_code: 'only' }), json({}, {}, 500));
	await assert.rejects(requestDeviceCode('client', 'notifications'), /invalid device/);
	await assert.rejects(requestDeviceCode('client', 'notifications'), /Unable to contact/);
});

test('polling respects intervals and slow_down while awaiting promise continuations', async (t) => {
	t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
	const fetch = fetchResponses(
		json({ error: 'authorization_pending' }),
		json({ error: 'slow_down', interval: 10 }),
		json({ access_token: 'oauth-token' }),
	);
	const result = pollDeviceCode('client', device);
	t.mock.timers.tick(4999);
	await flush();
	assert.equal(fetch.mock.callCount(), 0);
	t.mock.timers.tick(1);
	await flush();
	assert.equal(fetch.mock.callCount(), 1);
	t.mock.timers.tick(5000);
	await flush();
	assert.equal(fetch.mock.callCount(), 2);
	t.mock.timers.tick(9999);
	await flush();
	assert.equal(fetch.mock.callCount(), 2);
	t.mock.timers.tick(1);
	await flush();
	assert.equal((await result).access_token, 'oauth-token');
	assert.equal(
		String(fetch.mock.calls[2].arguments[1]?.body).includes(
			'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Adevice_code',
		),
		true,
	);
});

test('expiry stops polling without a request past the deadline', async (t) => {
	t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
	const fetch = fetchResponses(json({ error: 'authorization_pending' }));
	const result = assert.rejects(pollDeviceCode('client', { ...device, expires_in: 6 }), /expired/);
	t.mock.timers.tick(5000);
	await flush();
	t.mock.timers.tick(1000);
	await result;
	assert.equal(fetch.mock.callCount(), 1);
});

test('cancellation stops a pending poll and does not fetch', async () => {
	const controller = new AbortController();
	const fetch = fetchResponses();
	const result = assert.rejects(pollDeviceCode('client', device, controller.signal), {
		name: 'AbortError',
	});
	controller.abort();
	await result;
	assert.equal(fetch.mock.callCount(), 0);
});

test('denied authorization stops after the first poll', async (t) => {
	t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
	const fetch = fetchResponses(json({ error: 'access_denied' }));
	const result = assert.rejects(pollDeviceCode('client', device), /denied/);
	t.mock.timers.tick(5000);
	await result;
	assert.equal(fetch.mock.callCount(), 1);
});

test('refresh exchanges a refresh token without a client secret', async () => {
	const fetch = fetchResponses(
		json({ access_token: 'rotated' }),
		json({ error: 'bad_refresh_token' }),
	);
	assert.equal((await refreshAccessToken('client', 'refresh')).access_token, 'rotated');
	const params = fetch.mock.calls[0].arguments[1]?.body as URLSearchParams;
	assert.equal(params.get('grant_type'), 'refresh_token');
	assert.equal(params.get('refresh_token'), 'refresh');
	assert.equal(params.has('client_secret'), false);
	await assert.rejects(refreshAccessToken('client', 'invalid'), /reconnect/);
});

test('native delay rejects an already aborted signal and releases a completed listener', async (t) => {
	const controller = new AbortController();
	controller.abort();
	await assert.rejects(delay(1, { signal: controller.signal }), { name: 'AbortError' });
	t.mock.timers.enable({ apis: ['setTimeout'] });
	const signal = new AbortController().signal;
	const remove = t.mock.method(signal, 'removeEventListener');
	const result = delay(1, { signal });
	t.mock.timers.tick(1);
	await result;
	assert.equal(remove.mock.callCount(), 1);
});
