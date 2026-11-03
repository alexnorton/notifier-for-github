import browser from 'webextension-polyfill';
import {clientId, saveAuthorization, disconnect} from './lib/auth.js';
import {requestDeviceCode, pollDeviceCode} from './lib/oauth.js';
import localStore from './lib/local-store.js';

export default async function initAuthentication(onChanged) {
	const status = document.querySelector('#auth-status');
	const connectButton = document.querySelector('#connect-github');
	const disconnectButton = document.querySelector('#disconnect-github');
	const cancelButton = document.querySelector('#cancel-auth');
	const privateRepos = document.querySelector('#include-private-repos');
	const authorization = document.querySelector('#device-authorization');
	let controller;

	async function render() {
		const auth = await localStore.get('auth');
		status.textContent = auth ? `Connected as ${auth.login}.` : 'Not connected to GitHub.';
		connectButton.textContent = auth ? 'Reconnect to GitHub' : 'Connect to GitHub';
		disconnectButton.hidden = !auth;
		privateRepos.checked = Boolean(auth?.scope.split(/[ ,]+/).includes('repo'));
	}

	function setBusy(busy) {
		connectButton.disabled = busy;
		disconnectButton.disabled = busy;
		privateRepos.disabled = busy;
		cancelButton.hidden = !busy;
		if (!busy) {
			authorization.hidden = true;
		}
	}

	connectButton.addEventListener('click', async () => {
		controller = new AbortController();
		const {signal} = controller;
		setBusy(true);
		status.textContent = 'Requesting a verification code…';
		try {
			// Firefox host permissions can be revoked independently of installation.
			const granted = await browser.permissions.request({origins: ['https://github.com/*', 'https://api.github.com/*']});
			if (!granted) {
				throw new Error('Allow access to github.com and api.github.com to connect.');
			}

			const scope = privateRepos.checked ? 'notifications repo' : 'notifications';
			const device = await requestDeviceCode(clientId, scope, signal);
			document.querySelector('#device-code').textContent = device.user_code;
			authorization.hidden = false;
			status.textContent = 'Waiting for you to authorize on GitHub…';
			const data = await pollDeviceCode(clientId, device, signal);
			status.textContent = 'Checking notification access…';
			await saveAuthorization(data, signal);
			await render();
			await onChanged();
		} catch (error) {
			status.textContent = signal.aborted ? 'Connection cancelled.' : error.message;
		} finally {
			setBusy(false);
			controller = undefined;
		}
	});

	cancelButton.addEventListener('click', () => controller?.abort());
	window.addEventListener('pagehide', () => controller?.abort());
	disconnectButton.addEventListener('click', async () => {
		setBusy(true);
		try {
			await disconnect();
			await render();
			await onChanged();
		} catch (error) {
			status.textContent = error.message;
		} finally {
			setBusy(false);
		}
	});

	await render();
}
