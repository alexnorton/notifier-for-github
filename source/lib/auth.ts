import type { Authorization, TokenResponse, User } from '../types.ts';
import localStore from './local-store.ts';
import { refreshAccessToken } from './oauth.ts';

export const clientId = process.env.GITHUB_OAUTH_APP_CLIENT_ID || '';

// Coordinate refresh, sign-in and disconnect across the options and background pages.
function withAuthLock<T>(callback: () => Promise<T>): Promise<T> {
	return navigator.locks.request('github-oauth', callback);
}

function credentialsFromResponse(data: TokenResponse): Omit<Authorization, 'login'> {
	return {
		accessToken: data.access_token,
		refreshToken: data.refresh_token,
		expiresAt: data.expires_in ? Date.now() + data.expires_in * 1000 : undefined,
		refreshExpiresAt: data.refresh_token_expires_in
			? Date.now() + data.refresh_token_expires_in * 1000
			: undefined,
		scope: data.scope || '',
	};
}

async function clearAccountData() {
	const stored = await browser.storage.local.get(null);
	const keys = Object.keys(stored).filter(
		(key) =>
			['auth', 'user', 'lastModified', 'repositories'].includes(key) ||
			key.startsWith('github-notifier-'),
	);
	await browser.storage.local.remove(keys);
	if (await browser.permissions.contains({ permissions: ['notifications'] })) {
		const notifications = await browser.notifications.getAll();
		await Promise.all(
			Object.keys(notifications)
				.filter((id) => id.startsWith('github-notifier-'))
				.map((id) => browser.notifications.clear(id)),
		);
	}
}

export async function saveAuthorization(data: TokenResponse, signal?: AbortSignal) {
	const scopes = (data.scope || '').split(/[ ,]+/);
	if (!scopes.includes('notifications') && !scopes.includes('repo')) {
		throw new Error('GitHub did not grant notification access. Connect again.');
	}

	const headers = {
		Authorization: `Bearer ${data.access_token}`,
		Accept: 'application/vnd.github+json',
	};
	const requestSignal = AbortSignal.any(
		signal ? [signal, AbortSignal.timeout(15_000)] : [AbortSignal.timeout(15_000)],
	);
	const userResponse = await fetch('https://api.github.com/user', {
		headers,
		signal: requestSignal,
	});
	if (!userResponse.ok) {
		throw new Error('Unable to verify the GitHub account. Connect again.');
	}

	const user = (await userResponse.json()) as User;
	const notificationsResponse = await fetch('https://api.github.com/notifications?per_page=1', {
		headers,
		signal: requestSignal,
	});
	if (!notificationsResponse.ok) {
		throw new Error(
			'Notification access failed. Check the app’s permissions and organization approval.',
		);
	}

	return withAuthLock(async () => {
		signal?.throwIfAborted();
		await clearAccountData();
		await localStore.set('auth', { ...credentialsFromResponse(data), login: user.login });
	});
}

export async function disconnect() {
	return withAuthLock(clearAccountData);
}

export async function getAccessToken() {
	return withAuthLock(async () => {
		const auth = await localStore.get<Authorization>('auth');
		if (!auth?.accessToken) {
			throw new Error('missing token');
		}

		if (!auth.expiresAt || auth.expiresAt > Date.now() + 60_000) {
			return auth.accessToken;
		}

		if (!auth.refreshToken || (auth.refreshExpiresAt && auth.refreshExpiresAt <= Date.now())) {
			throw new Error('reconnect');
		}

		const data = await refreshAccessToken(clientId, auth.refreshToken);
		const next = {
			...credentialsFromResponse(data),
			login: auth.login,
			scope: data.scope || auth.scope,
		};
		await localStore.set('auth', next);
		return next.accessToken;
	});
}
