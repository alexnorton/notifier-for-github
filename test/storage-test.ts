import assert from 'node:assert/strict';
import { test } from 'node:test';
import localStore from '../source/lib/local-store.ts';
import options from '../source/options-storage.ts';
import { local } from './fixtures/browser.ts';

test('settings start with defaults and merge stored local preferences', async () => {
	assert.deepEqual(await options.getAll(), {
		showDesktopNotif: false,
		onlyParticipating: false,
	});
	local.options = { onlyParticipating: true };
	assert.equal((await options.getAll()).onlyParticipating, true);
	assert.equal((await options.getAll()).showDesktopNotif, false);
});

test('concurrent updates retain both changes and store plain local objects', async () => {
	local.auth = { accessToken: 'existing-token' };
	await Promise.all([
		options.set({ showDesktopNotif: true }),
		options.set({ onlyParticipating: true }),
	]);
	const value = await options.getAll();
	assert.equal(value.showDesktopNotif, true);
	assert.equal(value.onlyParticipating, true);
	assert.deepEqual(local.options, value);
	assert.deepEqual(local.auth, { accessToken: 'existing-token' });
});

test('local storage round trips and removes keys', async () => {
	await localStore.set('example', { login: 'octocat' });
	assert.deepEqual(await localStore.get('example'), { login: 'octocat' });
	await localStore.remove('example');
	assert.equal(await localStore.get('example'), undefined);
	assert.deepEqual(local, {});
});
