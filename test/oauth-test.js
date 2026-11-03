import test from 'ava';
import sinon from 'sinon';
import {requestDeviceCode, pollDeviceCode, refreshAccessToken} from '../source/lib/oauth.js';

function response(body) {
	return {ok: true, json: async () => body};
}

test.afterEach.always(() => {
	sinon.restore();
});

test.serial('device authorization sends the public client ID and requested scopes without a secret', async t => {
	const device = {device_code: 'device', user_code: 'ABCD-EFGH', interval: 5, expires_in: 900}; // eslint-disable-line camelcase
	global.fetch = sinon.stub().resolves(response(device));
	t.deepEqual(await requestDeviceCode('client-id', 'notifications'), device);
	const [url, options] = global.fetch.firstCall.args;
	t.is(url, 'https://github.com/login/device/code');
	t.is(options.body.get('client_id'), 'client-id');
	t.is(options.body.get('scope'), 'notifications');
	t.false(options.body.has('client_secret'));
});

test.serial('a missing client ID fails before contacting GitHub', async t => {
	global.fetch = sinon.stub();
	await t.throwsAsync(requestDeviceCode('', 'notifications'), {message: /GITHUB_OAUTH_APP_CLIENT_ID/});
	t.false(global.fetch.called);
});

test.serial('polling waits for the interval and backs off after slow_down', async t => {
	const clock = sinon.useFakeTimers({toFake: ['setTimeout', 'clearTimeout', 'Date']});
	global.fetch = sinon.stub();
	global.fetch.onCall(0).resolves(response({error: 'authorization_pending'}));
	global.fetch.onCall(1).resolves(response({error: 'slow_down', interval: 10}));
	global.fetch.onCall(2).resolves(response({access_token: 'oauth-token'})); // eslint-disable-line camelcase
	const result = pollDeviceCode('client', {device_code: 'device', interval: 5, expires_in: 900}); // eslint-disable-line camelcase
	await clock.tickAsync(4999);
	t.is(global.fetch.callCount, 0);
	await clock.tickAsync(1);
	t.is(global.fetch.callCount, 1);
	await clock.tickAsync(5000);
	t.is(global.fetch.callCount, 2);
	await clock.tickAsync(9999);
	t.is(global.fetch.callCount, 2);
	await clock.tickAsync(1);
	t.is((await result).access_token, 'oauth-token');
	t.is(global.fetch.lastCall.args[1].body.get('grant_type'), 'urn:ietf:params:oauth:grant-type:device_code');
});

test.serial('polling stops when the device code expires', async t => {
	const clock = sinon.useFakeTimers({toFake: ['setTimeout', 'clearTimeout', 'Date']});
	global.fetch = sinon.stub().resolves(response({error: 'authorization_pending'}));
	const assertion = t.throwsAsync(pollDeviceCode('client', {device_code: 'device', interval: 5, expires_in: 6}), {message: /expired/}); // eslint-disable-line camelcase
	await clock.tickAsync(6000);
	await assertion;
	t.is(global.fetch.callCount, 1);
});

test.serial('cancelling stops polling without another network request', async t => {
	const controller = new AbortController();
	global.fetch = sinon.stub();
	const assertion = t.throwsAsync(pollDeviceCode('client', {device_code: 'device', interval: 5, expires_in: 900}, controller.signal), {name: 'AbortError'}); // eslint-disable-line camelcase
	controller.abort();
	await assertion;
	t.false(global.fetch.called);
});

test.serial('denied authorization stops polling', async t => {
	global.fetch = sinon.stub().resolves(response({error: 'access_denied'}));
	await t.throwsAsync(pollDeviceCode('client', {device_code: 'device', interval: 0.001, expires_in: 900}), {message: /denied/}); // eslint-disable-line camelcase
	t.is(global.fetch.callCount, 1);
});

test.serial('device-flow refresh requires no client secret', async t => {
	global.fetch = sinon.stub().resolves(response({access_token: 'rotated-token'})); // eslint-disable-line camelcase
	await refreshAccessToken('client', 'refresh-token');
	const parameters = global.fetch.firstCall.args[1].body;
	t.is(parameters.get('refresh_token'), 'refresh-token');
	t.is(parameters.get('grant_type'), 'refresh_token');
	t.false(parameters.has('client_secret'));
});
