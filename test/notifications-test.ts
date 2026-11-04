import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { checkNotifications, openNotification } from '../source/lib/notifications-service.ts';
import type { GitHubNotification } from '../source/types.ts';
import { extension, fetchResponses, json, local, permissions } from './fixtures/browser.ts';

const notification: GitHubNotification = {
	id: '1',
	subject: { title: 'Review requested' },
	repository: { full_name: 'owner/repo' },
	reason: 'review_requested',
};
beforeEach(() => {
	local.auth = { accessToken: 'oauth-token' };
});

test('desktop notifications include thread details and create no cached payloads', async () => {
	const fetch = fetchResponses(json([notification, { ...notification, id: '2' }]));
	await checkNotifications('yesterday');
	assert.deepEqual(extension.notifications.create.mock.calls[0].arguments, [
		'github-notifier-1',
		{
			title: 'Review requested',
			message: 'owner/repo',
			contextMessage: 'PR Review Requested',
			type: 'basic',
			iconUrl: 'moz-extension://test/icon-github.svg',
		},
	]);
	assert.equal(extension.notifications.create.mock.callCount(), 2);
	assert.equal(
		new URL(String(fetch.mock.calls[0].arguments[0])).searchParams.get('since'),
		'yesterday',
	);
	assert.deepEqual(local, { auth: { accessToken: 'oauth-token' } });
});

test('missing notification permission skips fetching and displaying notifications', async () => {
	permissions.delete('notifications');
	const fetch = fetchResponses();
	await checkNotifications('yesterday');
	assert.equal(fetch.mock.callCount(), 0);
	assert.equal(extension.notifications.create.mock.callCount(), 0);
});

for (const onlyParticipating of [false, true]) {
	test(`notification clicks open a new inbox tab without API calls: participating=${onlyParticipating}`, async () => {
		local.options = { onlyParticipating };
		const fetch = fetchResponses();
		await openNotification('github-notifier-1');
		assert.deepEqual(extension.notifications.clear.mock.calls[0].arguments, ['github-notifier-1']);
		assert.deepEqual(extension.tabs.create.mock.calls[0].arguments, [
			{
				url: `https://github.com/notifications${onlyParticipating ? '/participating' : ''}`,
			},
		]);
		assert.equal(fetch.mock.callCount(), 0);
	});
}

test('an empty notification response creates no desktop notifications', async () => {
	fetchResponses(json([]));
	await checkNotifications('yesterday');
	assert.equal(extension.notifications.create.mock.callCount(), 0);
});

test('notification API and permission failures do not interrupt polling', async (t) => {
	t.mock.method(console, 'error', () => {});
	fetchResponses(json({}, {}, 500));
	await checkNotifications('yesterday');
	t.mock.method(extension.permissions, 'contains', async () => {
		throw new Error('unavailable');
	});
	await checkNotifications('yesterday');
	assert.equal(extension.notifications.create.mock.callCount(), 0);
});
