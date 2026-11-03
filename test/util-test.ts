import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderCount, renderError, renderWarning } from '../source/lib/badge.ts';
import { getNotificationReasonText } from '../source/lib/defaults.ts';
import { queryPermission, requestPermission } from '../source/lib/permissions-service.ts';
import { isNotificationTargetPage, parseFullName, parseLinkHeader } from '../source/util.ts';
import { extension, permissions } from './fixtures/browser.ts';

test('repository parsing and Link headers handle missing and multiple values', () => {
	assert.deepEqual(parseFullName('owner/repository'), { owner: 'owner', repository: 'repository' });
	assert.deepEqual(parseLinkHeader(null), {});
	assert.deepEqual(
		parseLinkHeader(
			'<https://api.github.com/items?page=2>; rel="next", <https://api.github.com/items?page=4>; rel="last"',
		),
		{ next: 'https://api.github.com/items?page=2', last: 'https://api.github.com/items?page=4' },
	);
});

for (const [path, matches] of [
	['/notifications', true],
	['/notifications/beta?query=is:unread', true],
	['/owner/repo/pull/1/files', true],
	['/owner/repo/issues/1', true],
	['/owner/repo/commit/abc', true],
	['/owner/repo/notifications', true],
	['/owner', false],
	['/notifications/read', false],
	['/owner/repo/commits', false],
] as const) {
	test(`navigation match: ${path}`, async () => {
		assert.equal(await isNotificationTargetPage(`https://github.com${path}`), matches);
	});
}

test('navigation matching excludes other origins and rejects malformed URLs', async () => {
	assert.equal(await isNotificationTargetPage('https://other.example/notifications'), false);
	await assert.rejects(isNotificationTargetPage(''));
});

for (const [count, text] of [
	[0, ''],
	[42, '42'],
	[10000, '∞'],
] as const) {
	test(`badge count ${count}`, () => {
		renderCount(count);
		assert.deepEqual(extension.action.setBadgeText.mock.calls[0].arguments, [{ text }]);
		assert.deepEqual(extension.action.setBadgeBackgroundColor.mock.calls[0].arguments, [
			{ color: [3, 102, 214, 255] },
		]);
		assert.deepEqual(extension.action.setTitle.mock.calls[0].arguments, [
			{ title: 'Notifier for GitHub' },
		]);
	});
}

for (const [message, symbol, title] of [
	['missing token', 'X', 'Connect to GitHub in the extension options'],
	['reconnect', '?', 'Reconnect to GitHub in the extension options'],
	['unknown', '?', 'Unknown error'],
	[
		'forbidden',
		'?',
		'GitHub denied access: check OAuth scopes, organization approval, SSO, or rate limits',
	],
] as const) {
	test(`badge error: ${message}`, () => {
		renderError(new Error(message));
		assert.deepEqual(extension.action.setBadgeText.mock.calls[0].arguments, [{ text: symbol }]);
		assert.deepEqual(extension.action.setTitle.mock.calls[0].arguments, [{ title }]);
	});
}

test('offline warning and notification reasons remain readable', () => {
	renderWarning('offline');
	assert.deepEqual(extension.action.setBadgeText.mock.calls[0].arguments, [{ text: 'off' }]);
	assert.equal(getNotificationReasonText('review_requested'), 'PR Review Requested');
	assert.equal(getNotificationReasonText('unknown'), '');
	assert.equal(getNotificationReasonText('constructor'), '');
});

test('optional permission helpers return grants and denials', async (t) => {
	assert.equal(await queryPermission('tabs'), true);
	permissions.delete('tabs');
	assert.equal(await queryPermission('tabs'), false);
	assert.equal(await requestPermission('notifications'), true);
	t.mock.method(extension.permissions, 'request', async () => false);
	assert.equal(await requestPermission('notifications'), false);
	assert.equal(await requestPermission('unrecognized'), false);
});

test('permission failures are caught, including rejected promises', async (t) => {
	t.mock.method(console, 'log', () => {});
	t.mock.method(extension.permissions, 'contains', async () => {
		throw new Error('unavailable');
	});
	t.mock.method(extension.permissions, 'request', async () => {
		throw new Error('denied');
	});
	assert.equal(await queryPermission('tabs'), false);
	assert.equal(await requestPermission('notifications'), false);
});
