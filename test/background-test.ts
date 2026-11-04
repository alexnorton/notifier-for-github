import assert from 'node:assert/strict';
import { afterEach, before, beforeEach, test } from 'node:test';
import { extension, fetchResponses, json, local } from './fixtures/browser.ts';

before(async () => {
	await import('../source/background.ts');
	// Drain initialization before each test's browser state is reset.
	await extension.runtime.onMessage.emit({ action: 'update' });
});
beforeEach(() => {
	local.auth = { accessToken: 'oauth-token' };
});
afterEach(() => {
	Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
});

for (const [interval, minutes] of [
	[0, 1],
	[30, 1],
	[120, 2],
]) {
	test(`polling interval ${interval} schedules ${minutes} minutes without storing the interval`, async () => {
		fetchResponses(json([], { 'X-Poll-Interval': String(interval) }));
		await extension.runtime.onMessage.emit({ action: 'update' });
		assert.deepEqual(extension.alarms.create.mock.calls.at(-1)?.arguments, [
			'update',
			{ delayInMinutes: minutes },
		]);
		assert.equal(local.interval, undefined);
		assert.equal(local.user, undefined);
	});
}

test('a failed update renders one error, schedules a retry, and allows the next alarm to succeed', async () => {
	fetchResponses(json({}, {}, 500), json([{}]));
	await extension.runtime.onMessage.emit({ action: 'update' });
	assert.equal(extension.action.setBadgeText.mock.callCount(), 1);
	assert.equal(extension.alarms.create.mock.callCount(), 1);
	assert.deepEqual(extension.action.setBadgeText.mock.calls.at(-1)?.arguments, [{ text: '?' }]);
	await extension.alarms.onAlarm.emit({ name: 'update' });
	assert.deepEqual(extension.action.setBadgeText.mock.calls.at(-1)?.arguments, [{ text: '1' }]);
	assert.equal(extension.alarms.create.mock.callCount(), 2);
});

test('offline polling shows a warning and schedules a retry without fetching', async () => {
	Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
	const fetch = fetchResponses();
	await extension.runtime.onMessage.emit({ action: 'update' });
	assert.equal(fetch.mock.callCount(), 0);
	assert.deepEqual(extension.action.setBadgeText.mock.calls.at(-1)?.arguments, [{ text: 'off' }]);
	assert.deepEqual(extension.alarms.create.mock.calls.at(-1)?.arguments, [
		'update',
		{ delayInMinutes: 1 },
	]);
});
