import initAuthentication from './auth-options.ts';
import { requestPermission } from './lib/permissions-service.ts';
import optionsStorage from './options-storage.ts';
import initRepositoriesForm from './repositories.ts';
import type { Options } from './types.ts';

document.addEventListener('DOMContentLoaded', async () => {
	try {
		document
			.querySelector('#options-form')
			?.addEventListener('submit', (event) => event.preventDefault());
		const inputs = document.querySelectorAll<HTMLInputElement>('#options-form input[name]');
		async function renderOptions() {
			const options = await optionsStorage.getAll();
			for (const input of inputs) {
				input.checked = options[input.name as keyof Options];
				if (input.name === 'filterNotifications') input.disabled = !options.showDesktopNotif;
			}
		}
		await renderOptions();
		for (const input of inputs) {
			input.addEventListener('change', async () => {
				try {
					if (input.checked && input.dataset.requestPermission) {
						input.checked = await requestPermission(input.dataset.requestPermission);
					}
					await optionsStorage.set({ [input.name]: input.checked });
					await renderOptions();
					if (input.name === 'filterNotifications') await initRepositoriesForm();
				} catch (error) {
					console.error(error);
				}
			});
		}
		browser.storage.onChanged.addListener((changes, area) => {
			if (area === 'local' && changes.options) void renderOptions();
		});
		await initAuthentication(async () => {
			await browser.runtime.sendMessage({ action: 'update' });
			await initRepositoriesForm();
		});
		await initRepositoriesForm();
	} catch (error) {
		console.error(error);
	}
});
