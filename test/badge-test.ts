import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderCount, renderError, renderOffline } from '../source/lib/badge.ts';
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
	['constructor', '?', 'Unknown error'],
	['client error', '!', 'GitHub rejected the request; check the extension options'],
	['server error', '?', 'GitHub having issues serving requests'],
	['network error', '?', 'You have to be connected to the Internet'],
	['parse error', '?', 'Unable to handle server response'],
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

test('offline badge preserves its title and color', () => {
	renderOffline();
	assert.deepEqual(extension.action.setBadgeText.mock.calls[0].arguments, [{ text: 'off' }]);
	assert.deepEqual(extension.action.setBadgeBackgroundColor.mock.calls[0].arguments, [
		{ color: [245, 159, 0, 255] },
	]);
	assert.deepEqual(extension.action.setTitle.mock.calls[0].arguments, [
		{ title: 'No Internet connection' },
	]);
});
