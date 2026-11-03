import delay from 'delay';

const tokenUrl = 'https://github.com/login/oauth/access_token';

/* eslint-disable camelcase */
const errorMessages = {
	access_denied: 'GitHub authorization was denied.',
	expired_token: 'The verification code expired. Connect again.',
	device_flow_disabled: 'Enable Device Flow in your GitHub OAuth App settings.',
	incorrect_client_credentials: 'Check GITHUB_OAUTH_APP_CLIENT_ID in .env, then rebuild.',
	bad_refresh_token: 'reconnect',
	incorrect_device_code: 'The verification code is invalid. Connect again.'
};
/* eslint-enable camelcase */

export function oauthError(code) {
	return new Error(errorMessages[code] || 'GitHub authorization failed. Try connecting again.');
}

async function post(url, parameters, signal) {
	const response = await fetch(url, {
		method: 'POST',
		headers: {Accept: 'application/json'},
		body: new URLSearchParams(parameters),
		credentials: 'omit',
		signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)].filter(Boolean))
	});

	if (!response.ok) {
		throw new Error('Unable to contact GitHub authorization. Try again.');
	}

	return response.json();
}

export async function requestDeviceCode(clientId, scope, signal) {
	if (!clientId) {
		throw new Error('Set GITHUB_OAUTH_APP_CLIENT_ID in .env, then rebuild the extension.');
	}

	const data = await post('https://github.com/login/device/code', {
		client_id: clientId, // eslint-disable-line camelcase
		scope
	}, signal);

	if (data.error) {
		throw oauthError(data.error);
	}

	if (!data.device_code || !data.user_code || !(data.expires_in > 0) || !(data.interval > 0)) {
		throw new Error('GitHub returned an invalid device authorization response.');
	}

	return data;
}

export async function pollDeviceCode(clientId, device, signal) {
	const expiresAt = Date.now() + (device.expires_in * 1000);
	let interval = device.interval * 1000;

	while (Date.now() < expiresAt) {
		await delay(Math.min(interval, expiresAt - Date.now()), {signal});
		if (Date.now() >= expiresAt) {
			break;
		}

		const data = await post(tokenUrl, {
			client_id: clientId, // eslint-disable-line camelcase
			device_code: device.device_code, // eslint-disable-line camelcase
			grant_type: 'urn:ietf:params:oauth:grant-type:device_code' // eslint-disable-line camelcase
		}, signal);

		if (data.access_token) {
			return data;
		}

		if (data.error === 'slow_down') {
			interval = Math.max(interval + 5000, (data.interval || 0) * 1000);
		} else if (data.error !== 'authorization_pending') {
			throw oauthError(data.error);
		}
	}

	throw oauthError('expired_token');
}

export async function refreshAccessToken(clientId, refreshToken) {
	const data = await post(tokenUrl, {
		client_id: clientId, // eslint-disable-line camelcase
		grant_type: 'refresh_token', // eslint-disable-line camelcase
		refresh_token: refreshToken // eslint-disable-line camelcase
	});

	if (data.error || !data.access_token) {
		throw oauthError(data.error);
	}

	return data;
}
