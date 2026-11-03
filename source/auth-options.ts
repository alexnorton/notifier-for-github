import { clientId, disconnect, saveAuthorization } from './lib/auth.ts';
import { element } from './lib/dom.ts';
import localStore from './lib/local-store.ts';
import { pollDeviceCode, requestDeviceCode } from './lib/oauth.ts';
import type { Authorization } from './types.ts';

export default async function initAuthentication(onChanged: () => Promise<void>) {
	const status = element<HTMLElement>('#auth-status');
	const connectButton = element<HTMLButtonElement>('#connect-github');
	const disconnectButton = element<HTMLButtonElement>('#disconnect-github');
	const cancelButton = element<HTMLButtonElement>('#cancel-auth');
	const privateRepos = element<HTMLInputElement>('#include-private-repos');
	const authorization = element<HTMLElement>('#device-authorization');
	let controller: AbortController | undefined;

	async function render() {
		const auth = await localStore.get<Authorization>('auth');
		status.textContent = auth ? `Connected as ${auth.login}.` : 'Not connected to GitHub.';
		connectButton.textContent = auth ? 'Reconnect to GitHub' : 'Connect to GitHub';
		disconnectButton.hidden = !auth;
		privateRepos.checked = Boolean(auth?.scope.split(/[ ,]+/).includes('repo'));
	}

	function setBusy(busy: boolean) {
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
		const { signal } = controller;
		setBusy(true);
		status.textContent = 'Requesting a verification code…';
		try {
			// Firefox host permissions can be revoked independently of installation.
			const granted = await browser.permissions.request({
				origins: ['https://github.com/*', 'https://api.github.com/*'],
			});
			if (!granted) {
				throw new Error('Allow access to github.com and api.github.com to connect.');
			}

			const scope = privateRepos.checked ? 'notifications repo' : 'notifications';
			const device = await requestDeviceCode(clientId, scope, signal);
			element('#device-code').textContent = device.user_code;
			authorization.hidden = false;
			status.textContent = 'Waiting for you to authorize on GitHub…';
			const data = await pollDeviceCode(clientId, device, signal);
			status.textContent = 'Checking notification access…';
			await saveAuthorization(data, signal);
			await render();
			await onChanged();
		} catch (error) {
			status.textContent = signal.aborted
				? 'Connection cancelled.'
				: error instanceof Error
					? error.message
					: String(error);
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
			status.textContent = error instanceof Error ? error.message : String(error);
		} finally {
			setBusy(false);
		}
	});

	await render();
}
