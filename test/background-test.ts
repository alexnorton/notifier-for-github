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

for (const onlyParticipating of [false, true]) {
	test(`toolbar and desktop notification clicks open the selected inbox: participating=${onlyParticipating}`, async () => {
		local.options = { onlyParticipating };
		const fetch = fetchResponses();
		await extension.action.onClicked.emit();
		await extension.notifications.onClicked.emit('github-notifier-1');
		assert.deepEqual(
			extension.tabs.create.mock.calls.map((call) => call.arguments[0].url),
			[
				`https://github.com/notifications${onlyParticipating ? '/participating' : ''}`,
				`https://github.com/notifications${onlyParticipating ? '/participating' : ''}`,
			],
		);
		assert.equal(fetch.mock.callCount(), 0);
	});
}

test('desktop notifications are opt-in and repeated polling timestamps do not duplicate them', async () => {
	const lastModified = 'Thu, 01 Jan 2026 00:00:00 GMT';
	const fetch = fetchResponses(json([], { 'Last-Modified': lastModified }));
	await extension.runtime.onMessage.emit({ action: 'update' });
	assert.equal(fetch.mock.callCount(), 1);
	assert.equal(extension.notifications.create.mock.callCount(), 0);

	local.options = { showDesktopNotif: true };
	const newer = 'Fri, 02 Jan 2026 00:00:00 GMT';
	const updates = fetchResponses(
		json([], { 'Last-Modified': newer }),
		json([
			{
				id: '1',
				subject: { title: 'Update' },
				repository: { full_name: 'owner/repo' },
				reason: 'mention',
			},
		]),
		json([], { 'Last-Modified': newer }),
	);
	await extension.runtime.onMessage.emit({ action: 'update' });
	await extension.alarms.onAlarm.emit({ name: 'update' });
	assert.equal(updates.mock.callCount(), 3);
	assert.equal(extension.notifications.create.mock.callCount(), 1);
	assert.equal(local['github-notifier-1'], undefined);
	assert.equal(local.lastModified, newer);
});
