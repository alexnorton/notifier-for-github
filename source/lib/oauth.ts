import type { TokenResponse } from '../types.ts';
import delay from './delay.ts';

export interface DeviceCode {
	device_code: string;
	user_code: string;
	expires_in: number;
	interval: number;
}

const tokenUrl = 'https://github.com/login/oauth/access_token';
const errorMessages: Record<string, string> = {
	access_denied: 'GitHub authorization was denied.',
	expired_token: 'The verification code expired. Connect again.',
	device_flow_disabled: 'Enable Device Flow in your GitHub OAuth App settings.',
	incorrect_client_credentials: 'Check GITHUB_OAUTH_APP_CLIENT_ID in .env, then rebuild.',
	bad_refresh_token: 'reconnect',
	incorrect_device_code: 'The verification code is invalid. Connect again.',
};

export function oauthError(code?: string) {
	return new Error(
		errorMessages[code || ''] || 'GitHub authorization failed. Try connecting again.',
	);
}

async function post<T>(
	url: string,
	parameters: Record<string, string>,
	signal?: AbortSignal,
): Promise<T & { error?: string }> {
	const response = await fetch(url, {
		method: 'POST',
		headers: { Accept: 'application/json' },
		body: new URLSearchParams(parameters),
		credentials: 'omit',
		signal: AbortSignal.any(
			signal ? [signal, AbortSignal.timeout(15_000)] : [AbortSignal.timeout(15_000)],
		),
	});

	if (!response.ok) {
		throw new Error('Unable to contact GitHub authorization. Try again.');
	}

	return response.json() as Promise<T & { error?: string }>;
}

export async function requestDeviceCode(clientId: string, signal?: AbortSignal) {
	if (!clientId) {
		throw new Error('Set GITHUB_OAUTH_APP_CLIENT_ID in .env, then rebuild the extension.');
	}

	const data = await post<DeviceCode>(
		'https://github.com/login/device/code',
		{
			client_id: clientId,
			scope: 'notifications',
		},
		signal,
	);

	if (data.error) {
		throw oauthError(data.error);
	}

	if (!data.device_code || !data.user_code || !(data.expires_in > 0) || !(data.interval > 0)) {
		throw new Error('GitHub returned an invalid device authorization response.');
	}

	return data;
}

export async function pollDeviceCode(
	clientId: string,
	device: DeviceCode,
	signal?: AbortSignal,
): Promise<TokenResponse> {
	const expiresAt = Date.now() + device.expires_in * 1000;
	let interval = device.interval * 1000;

	while (Date.now() < expiresAt) {
		await delay(Math.min(interval, expiresAt - Date.now()), { signal });
		if (Date.now() >= expiresAt) {
			break;
		}

		const data = await post<Partial<TokenResponse> & { interval?: number }>(
			tokenUrl,
			{
				client_id: clientId,
				device_code: device.device_code,
				grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
			},
			signal,
		);

		if (data.access_token) {
			return { ...data, access_token: data.access_token };
		}

		if (data.error === 'slow_down') {
			interval = Math.max(interval + 5000, (data.interval || 0) * 1000);
		} else if (data.error !== 'authorization_pending') {
			throw oauthError(data.error);
		}
	}

	throw oauthError('expired_token');
}

export async function refreshAccessToken(
	clientId: string,
	refreshToken: string,
): Promise<TokenResponse> {
	const data = await post<Partial<TokenResponse> & { interval?: number }>(tokenUrl, {
		client_id: clientId,
		grant_type: 'refresh_token',
		refresh_token: refreshToken,
	});

	if (data.error || !data.access_token) {
		throw oauthError(data.error);
	}

	return { ...data, access_token: data.access_token };
}
