import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderCount, renderError, renderWarning } from '../source/lib/badge.ts';
import { getNotificationReasonText } from '../source/lib/defaults.ts';
import { extension } from './fixtures/browser.ts';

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
