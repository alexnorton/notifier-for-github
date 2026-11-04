import initAuthentication from './auth-options.ts';
import optionsStorage from './options-storage.ts';
import type { Options } from './types.ts';

document.addEventListener('DOMContentLoaded', async () => {
	try {
		document
			.querySelector('#options-form')
			?.addEventListener('submit', (event) => event.preventDefault());
		const inputs = document.querySelectorAll<HTMLInputElement>('#options-form input[name]');
		async function renderOptions() {
			const options = await optionsStorage.getAll();
			for (const input of inputs) input.checked = options[input.name as keyof Options];
		}
		await renderOptions();
		for (const input of inputs) {
			input.addEventListener('change', async () => {
				try {
					if (input.checked && input.name === 'showDesktopNotif') {
						input.checked = await browser.permissions.request({ permissions: ['notifications'] });
					}
					await optionsStorage.set({ [input.name]: input.checked });
				} catch (error) {
					console.error(error);
				}
				await renderOptions();
			});
		}
		browser.storage.onChanged.addListener((changes, area) => {
			if (area === 'local' && changes.options) void renderOptions();
		});
		await initAuthentication(async () => {
			await browser.runtime.sendMessage({ action: 'update' });
		});
	} catch (error) {
		console.error(error);
	}
});
