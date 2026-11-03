import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import * as notifications from '../source/lib/notifications-service.ts';
import { openTab } from '../source/lib/tabs-service.ts';
import type { GitHubNotification } from '../source/types.ts';
import {
	audioCreated,
	audioPlayed,
	extension,
	fetchResponses,
	json,
	local,
	permissions,
} from './fixtures/browser.ts';

const notification: GitHubNotification = {
	id: '1',
	subject: {
		title: 'Review requested',
		type: 'PullRequest',
		url: 'https://api.github.com/repos/owner/repo/pulls/42',
	},
	repository: { full_name: 'owner/repo', html_url: 'https://github.com/owner/repo' },
	reason: 'review_requested',
	updated_at: '2026-01-01T00:00:00Z',
	last_read_at: '2025-12-31T00:00:00Z',
};
beforeEach(() => {
	local.auth = { accessToken: 'oauth-token' };
});

test('notification payload preserves title, repository, reason, and extension icon', () => {
	assert.deepEqual(notifications.getNotificationObject(notification), {
		title: 'Review requested',
		message: 'owner/repo',
		contextMessage: 'PR Review Requested',
		type: 'basic',
		iconUrl: 'moz-extension://test/icon-github.svg',
	});
});

test('desktop notifications are stored for click handling and honor permissions', async () => {
	await notifications.showNotifications([notification]);
	assert.deepEqual(local['github-notifier-1'], notification);
	assert.equal(extension.notifications.create.mock.callCount(), 1);
	permissions.delete('notifications');
	await notifications.showNotifications([{ ...notification, id: '2' }]);
	assert.equal(extension.notifications.create.mock.callCount(), 1);
});

test('clicking a notification opens the first unread comment and removes its cache', async () => {
	local['github-notifier-1'] = notification;
	const fetch = fetchResponses(
		json([{ html_url: 'https://github.com/owner/repo/pull/42#comment' }]),
	);
	await notifications.openNotification('github-notifier-1');
	assert.equal(local['github-notifier-1'], undefined);
	assert.deepEqual(extension.notifications.clear.mock.calls[0].arguments, ['github-notifier-1']);
	assert.equal(
		extension.tabs.create.mock.calls[0].arguments[0].url,
		'https://github.com/owner/repo/pull/42#comment',
	);
	assert.equal(
		new URL(String(fetch.mock.calls[0].arguments[0])).searchParams.get('since'),
		'2025-12-31T00:00:01.000Z',
	);
});

test('without unread comments the notification opens the issue or pull request', async () => {
	local['github-notifier-1'] = notification;
	fetchResponses(json([]), json({ html_url: 'https://github.com/owner/repo/pull/42' }));
	await notifications.openNotification('github-notifier-1');
	assert.equal(
		extension.tabs.create.mock.calls[0].arguments[0].url,
		'https://github.com/owner/repo/pull/42',
	);
});

test('detail lookup failures use a GitHub page URL rather than an API URL', async () => {
	local['github-notifier-1'] = notification;
	fetchResponses(json({}, {}, 403));
	await notifications.openNotification('github-notifier-1');
	assert.equal(
		extension.tabs.create.mock.calls[0].arguments[0].url,
		'https://github.com/owner/repo/pull/42',
	);
});

for (const invalid of [
	undefined,
	{ ...notification, subject: { ...notification.subject, url: null } },
	{ ...notification, subject: { ...notification.subject, type: 'Unknown' } },
]) {
	test(`unresolvable notification falls back to the inbox: ${invalid?.subject.type || 'missing'}`, async () => {
		local['github-notifier-1'] = invalid;
		const fetch = fetchResponses();
		await notifications.openNotification('github-notifier-1');
		assert.equal(
			extension.tabs.create.mock.calls[0].arguments[0].url,
			'https://github.com/notifications',
		);
		assert.equal(fetch.mock.callCount(), 0);
	});
}

test('repository invitations open the invitations page', async () => {
	local['github-notifier-1'] = {
		...notification,
		subject: { ...notification.subject, type: 'RepositoryInvitation' },
	};
	await notifications.openNotification('github-notifier-1');
	assert.equal(
		extension.tabs.create.mock.calls[0].arguments[0].url,
		'https://github.com/owner/repo/invitations',
	);
});

test('desktop filters suppress unselected repositories and sound plays for matching updates', async () => {
	local.options = { showDesktopNotif: true, playNotifSound: true, filterNotifications: true };
	local.repositories = { owner: { repo: true } };
	fetchResponses(
		json([
			notification,
			{
				...notification,
				id: '2',
				repository: { full_name: 'other/repo', html_url: 'https://github.com/other/repo' },
			},
		]),
	);
	await notifications.checkNotifications('2025-12-30T00:00:00Z');
	assert.equal(extension.notifications.create.mock.callCount(), 1);
	assert.equal(local['github-notifier-2'], undefined);
	assert.equal(audioPlayed.mock.callCount(), 1);
	assert.equal(audioCreated.mock.calls[0].arguments[0], 'moz-extension://test/sounds/bell.ogg');
});

test('no matching updates produce neither sound nor desktop notifications', async () => {
	local.options = { showDesktopNotif: true, playNotifSound: true };
	fetchResponses(json([]));
	await notifications.checkNotifications('yesterday');
	assert.equal(extension.notifications.create.mock.callCount(), 0);
	assert.equal(audioPlayed.mock.callCount(), 0);
});

test('notification polling failures do not escape the background handler', async (t) => {
	t.mock.method(console, 'error', () => {});
	fetchResponses(json({}, {}, 500));
	await notifications.checkNotifications('yesterday');
	assert.equal(extension.notifications.create.mock.callCount(), 0);
});

test('tab reuse selects the first matching tab when enabled and permitted', async (t) => {
	local.options = { reuseTabs: true };
	t.mock.method(extension.tabs, 'query', async () => [
		{ id: 42, active: false, highlighted: false, index: 0, pinned: false, incognito: false },
	]);
	await openTab('https://github.com/notifications');
	assert.deepEqual(extension.tabs.update.mock.calls[0].arguments, [
		42,
		{ url: 'https://github.com/notifications', active: true },
	]);
	assert.equal(extension.tabs.create.mock.callCount(), 0);
});

for (const reuse of [false, true]) {
	test(`a fresh tab opens when reuse is disabled or no matching tab exists: ${reuse}`, async () => {
		local.options = { reuseTabs: reuse };
		await openTab('https://github.com/notifications');
		assert.equal(
			extension.tabs.create.mock.calls[0].arguments[0].url,
			'https://github.com/notifications',
		);
	});
}

test('without tabs permission a new tab opens even when reuse is enabled', async () => {
	local.options = { reuseTabs: true };
	permissions.delete('tabs');
	await openTab('https://github.com/notifications');
	assert.equal(extension.tabs.query.mock.callCount(), 0);
	assert.equal(extension.tabs.create.mock.callCount(), 1);
});
