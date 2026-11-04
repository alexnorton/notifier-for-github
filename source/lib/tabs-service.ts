import optionsStorage from '../options-storage.ts';
import { queryPermission } from './permissions-service.ts';

export async function openTab(url: string) {
	const { reuseTabs } = await optionsStorage.getAll();
	const permissionGranted = await queryPermission('tabs');
	if (reuseTabs && permissionGranted) {
		const matchingUrls = [url];
		if (url.endsWith('/notifications')) {
			matchingUrls.push(`${url}?query=`, `${url}?query=is%3Aunread`);
		}

		const existingTabs = await browser.tabs.query({ currentWindow: true, url: matchingUrls });
		if (existingTabs[0]?.id !== undefined) {
			return browser.tabs.update(existingTabs[0].id, { url, active: true });
		}
	}

	return browser.tabs.create({ url });
}
