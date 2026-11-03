import test from 'ava';
import * as api from '../source/lib/api.js';
import {fakeFetch} from './util.js';

test.beforeEach(t => {
	t.context.service = Object.assign({}, api);
	t.context.defaultOptions = {
		options: {
			token: 'a1b2c3d4e5f6g7h8i9j0a1b2c3d4e5f6g7h8i9j0',
			rootUrl: 'https://api.github.com',
			onlyParticipating: false
		}
	};

	browser.flush();
	browser.storage.local.get.resolves({auth: {accessToken: 'oauth-test-token'}});

	browser.storage.sync.get.callsFake((key, cb) => {
		cb(t.context.defaultOptions);
	});
});

test.serial('#getApiUrl always uses github.com, ignoring legacy Enterprise settings', async t => {
	browser.storage.sync.get.callsFake((key, callback) => callback({options: {rootUrl: 'https://enterprise.example'}}));
	t.is(await api.getApiUrl(), 'https://api.github.com');
	t.is(await api.getGitHubOrigin(), 'https://github.com');
});

test.serial('#getTabUrl uses default page if rootUrl matches GitHub', async t => {
	const {service} = t.context;

	browser.storage.sync.get.callsFake((storageName, callback) => {
		callback({
			options: {
				rootUrl: 'https://api.github.com/',
				onlyParticipating: false
			}
		});
	});

	t.is(await service.getTabUrl(), 'https://github.com/notifications');
});

test.serial('#getTabUrl respects useParticipatingCount setting', async t => {
	const {service} = t.context;

	browser.storage.sync.get.callsFake((storageName, callback) => {
		callback({
			options: {
				rootUrl: 'https://api.github.com/',
				onlyParticipating: true
			}
		});
	});

	t.is(await service.getTabUrl(), 'https://github.com/notifications/participating');
});

test.serial('#getNotificationCount promise resolves response of 0 notifications if Link header is null', async t => {
	const {service} = t.context;

	global.fetch = fakeFetch();

	const response = await service.getNotificationCount();
	t.deepEqual(response, {count: 0, interval: 60, lastModified: 'Thu, 01 Jan 1970 00:00:00 GMT'});
});

test.serial('#getNotificationCount promise resolves response of N notifications according to Link header', async t => {
	const {service} = t.context;

	global.fetch = fakeFetch({
		headers: {
			// eslint-disable-next-line quote-props
			'Link': `<https://api.github.com/resource?page=1>; rel="next",
							 <https://api.github.com/resource?page=2>; rel="last"`
		}
	});

	t.deepEqual(await service.getNotificationCount(), {count: 2, interval: 60, lastModified: 'Thu, 01 Jan 1970 00:00:00 GMT'});

	global.fetch = fakeFetch({
		headers: {
			// eslint-disable-next-line quote-props
			'Link': `<https://api.github.com/resource?page=1>; rel="next",
							 <https://api.github.com/resource?page=2>; rel="next",
							 <https://api.github.com/resource?page=3>; rel="last"`
		}
	});

	t.deepEqual(await service.getNotificationCount(), {count: 3, interval: 60, lastModified: 'Thu, 01 Jan 1970 00:00:00 GMT'});
});

test.serial('#makeApiRequest returns rejected promise for 4xx status codes', async t => {
	const {service} = t.context;

	global.fetch = fakeFetch({
		status: 404,
		statusText: 'Not found'
	});

	await t.throwsAsync(service.makeApiRequest('notifications'), {
		message: 'client error'
	});
});

test.serial('#makeApiRequest returns rejected promise for 5xx status codes', async t => {
	const {service} = t.context;

	global.fetch = fakeFetch({
		status: 501
	});

	await t.throwsAsync(service.makeApiRequest('notifications'), {
		message: 'server error'
	});
});

test.serial('#makeApiRequest makes networkRequest for provided url', async t => {
	const {service} = t.context;

	global.fetch = fakeFetch();

	await service.makeApiRequest('/resource');

	t.true(global.fetch.calledWith('https://api.github.com/resource'));
});

test.serial('#makeApiRequest makes networkRequest with provided params', async t => {
	const {service} = t.context;

	global.fetch = fakeFetch({
		body: 'Sindre is awesome'
	});

	await service.makeApiRequest('/resource', {user: 'sindre'});

	t.true(global.fetch.calledWith('https://api.github.com/resource?user=sindre'));
});

test.serial('#getHeaders reads OAuth credentials from local storage', async t => {
	const headers = await api.getHeaders();
	t.is(headers.Authorization, 'Bearer oauth-test-token');
});

test.serial('#makeApiRequest preserves missing-auth errors without making a request', async t => {
	browser.storage.local.get.resolves({});
	global.fetch = fakeFetch();
	await t.throwsAsync(api.makeApiRequest('/notifications'), {message: 'missing token'});
	t.false(global.fetch.called);
});

for (const [status, message] of [[401, 'reconnect'], [403, 'forbidden']]) {
	test.serial(`#makeApiRequest distinguishes HTTP ${status}`, async t => {
		global.fetch = fakeFetch({status});
		await t.throwsAsync(api.makeApiRequest('/notifications'), {message});
	});
}
