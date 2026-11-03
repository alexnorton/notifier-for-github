import assert from 'node:assert/strict';
import { test } from 'node:test';
import localStore from '../source/lib/local-store.ts';
import options from '../source/options-storage.ts';
import repositories from '../source/repositories-storage.ts';
import { local } from './fixtures/browser.ts';

test('settings start with defaults and merge stored local preferences', async () => {
	assert.deepEqual(await options.getAll(), {
		playNotifSound: false,
		showDesktopNotif: false,
		onlyParticipating: false,
		reuseTabs: false,
		updateCountOnNavigation: false,
		filterNotifications: false,
	});
	assert.deepEqual(await repositories.getAll(), {});
	local.options = { onlyParticipating: true };
	assert.equal((await options.getAll()).onlyParticipating, true);
	assert.equal((await options.getAll()).playNotifSound, false);
});

test('concurrent updates retain both changes and store plain local objects', async () => {
	local.auth = { accessToken: 'existing-token' };
	local.options = { onlyParticipating: true };
	await Promise.all([
		options.set({ playNotifSound: true }),
		options.set({ filterNotifications: true }),
	]);
	const value = await options.getAll();
	assert.equal(value.playNotifSound, true);
	assert.equal(value.filterNotifications, true);
	assert.equal(value.onlyParticipating, true);
	assert.deepEqual(local.options, value);
	assert.deepEqual(local.auth, { accessToken: 'existing-token' });
});

test('repository updates retain other owners and can replace the entire tree', async () => {
	local.repositories = { octocat: { 'hello-world': true, other: false } };
	await repositories.set({ other: { repo: true } });
	assert.deepEqual(await repositories.getAll(), {
		octocat: { 'hello-world': true, other: false },
		other: { repo: true },
	});
	await repositories.setAll({ fresh: { repo: false } });
	assert.deepEqual(await repositories.getAll(), { fresh: { repo: false } });
	assert.deepEqual(local.repositories, { fresh: { repo: false } });
});

test('local storage round trips, removes keys, and clears', async () => {
	await localStore.set('user', { login: 'octocat' });
	assert.deepEqual(await localStore.get('user'), { login: 'octocat' });
	await localStore.remove('user');
	assert.equal(await localStore.get('user'), undefined);
	local.interval = 60;
	await localStore.clear();
	assert.deepEqual(local, {});
});
