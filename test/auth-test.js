import test from 'ava';
import sinon from 'sinon';
import {getAccessToken, saveAuthorization, disconnect} from '../source/lib/auth.js';

test.beforeEach(t => {
	browser.flush();
	t.context.stored = {};
	browser.storage.local.get.callsFake(async key => key === null ? t.context.stored : {[key]: t.context.stored[key]});
	browser.storage.local.set.callsFake(async values => Object.assign(t.context.stored, values));
	browser.storage.local.remove.callsFake(async keys => {
		for (const key of Array.isArray(keys) ? keys : [keys]) {
			delete t.context.stored[key];
		}
	});
	browser.storage.sync.remove.resolves();
	browser.permissions.contains.resolves(false);
});

test.serial('missing local credentials require connecting', async t => {
	await t.throwsAsync(getAccessToken(), {message: 'missing token'});
});

test.serial('non-expiring tokens are read locally without contacting GitHub', async t => {
	t.context.stored.auth = {accessToken: 'oauth-token'};
	global.fetch = sinon.stub();
	t.is(await getAccessToken(), 'oauth-token');
	t.false(global.fetch.called);
});

test.serial('concurrent expired-token requests refresh once and store rotated credentials', async t => {
	t.context.stored.auth = {accessToken: 'old', refreshToken: 'refresh', expiresAt: 1, login: 'octocat', scope: 'notifications'};
	global.fetch = sinon.stub().resolves({ok: true, json: async () => ({access_token: 'new', refresh_token: 'new-refresh', expires_in: 28800})}); // eslint-disable-line camelcase
	t.deepEqual(await Promise.all([getAccessToken(), getAccessToken()]), ['new', 'new']);
	t.is(global.fetch.callCount, 1);
	t.is(t.context.stored.auth.refreshToken, 'new-refresh');
	t.is(t.context.stored.auth.login, 'octocat');
	t.true(t.context.stored.auth.expiresAt > Date.now());
	t.false(browser.storage.sync.set.called);
});

test.serial('expired credentials without a valid refresh token require reconnecting', async t => {
	t.context.stored.auth = {accessToken: 'old', expiresAt: 1};
	await t.throwsAsync(getAccessToken(), {message: 'reconnect'});
});

test.serial('sign-in verifies identity and notifications before saving, then clears previous account data', async t => {
	Object.assign(t.context.stored, {user: {login: 'old'}, lastModified: 'yesterday', 'github-notifier-1': {}, interval: 60});
	global.fetch = sinon.stub();
	global.fetch.onCall(0).resolves({ok: true, json: async () => ({login: 'octocat'})});
	global.fetch.onCall(1).resolves({ok: true});
	await saveAuthorization({access_token: 'oauth-token', scope: 'notifications'}); // eslint-disable-line camelcase
	t.is(t.context.stored.auth.login, 'octocat');
	t.is(t.context.stored.auth.accessToken, 'oauth-token');
	t.is(t.context.stored.user, undefined);
	t.is(t.context.stored.lastModified, undefined);
	t.is(t.context.stored['github-notifier-1'], undefined);
	t.is(t.context.stored.interval, 60);
	t.true(global.fetch.secondCall.args[0].includes('/notifications?'));
	t.false(browser.storage.sync.set.called);
});

test.serial('failed notification verification preserves the existing account', async t => {
	t.context.stored.auth = {accessToken: 'previous'};
	global.fetch = sinon.stub();
	global.fetch.onCall(0).resolves({ok: true, json: async () => ({login: 'octocat'})});
	global.fetch.onCall(1).resolves({ok: false});
	await t.throwsAsync(saveAuthorization({access_token: 'new', scope: 'repo'}), {message: /Notification access failed/}); // eslint-disable-line camelcase
	t.is(t.context.stored.auth.accessToken, 'previous');
});

test.serial('disconnect clears credentials and account caches while preserving unrelated settings', async t => {
	Object.assign(t.context.stored, {auth: {accessToken: 'oauth-token'}, user: {}, lastModified: 'yesterday', interval: 60});
	await disconnect();
	t.deepEqual(t.context.stored, {interval: 60});
	t.true(browser.storage.sync.remove.calledWith('repositories'));
});
