import optionsStorage from '../options-storage.ts';
import { queryPermission } from './permissions-service.ts';

export async function createTab(url: string) {
	return browser.tabs.create({ url });
}

export async function updateTab(tabId: number, options: browser.tabs._UpdateUpdateProperties) {
	return browser.tabs.update(tabId, options);
}

export async function queryTabs(urlList: string[]) {
	const currentWindow = true;
	return browser.tabs.query({ currentWindow, url: urlList });
}

export async function openTab(url: string) {
	const { reuseTabs } = await optionsStorage.getAll();
	const permissionGranted = await queryPermission('tabs');
	if (reuseTabs && permissionGranted) {
		const matchingUrls = [url];
		if (url.endsWith('/notifications')) {
			matchingUrls.push(`${url}?query=`, `${url}?query=is%3Aunread`);
		}

		const existingTabs = await queryTabs(matchingUrls);
		if (existingTabs[0]?.id !== undefined) {
			return updateTab(existingTabs[0].id, { url, active: true });
		}
	}

	return createTab(url);
}
