import { getNotificationCount, getTabUrl } from './lib/api.ts';
import { renderCount, renderError, renderWarning } from './lib/badge.ts';
import delay from './lib/delay.ts';
import localStore from './lib/local-store.ts';
import { checkNotifications, openNotification } from './lib/notifications-service.ts';
import { openTab } from './lib/tabs-service.ts';
import optionsStorage from './options-storage.ts';
import { isNotificationTargetPage } from './util.ts';

async function scheduleNextAlarm(interval = 60) {
	const intervalSetting = (await localStore.get<number>('interval')) || 60;
	const intervalValue = interval || 60;

	if (intervalSetting !== intervalValue) {
		localStore.set('interval', intervalValue);
	}

	// Delay less than 1 minute will cause a warning
	const delayInMinutes = Math.max(Math.ceil(intervalValue / 60), 1);

	await browser.alarms.clear('update');
	await browser.alarms.create('update', { delayInMinutes });
}

async function handleLastModified(newLastModified: string) {
	const lastModified = (await localStore.get<string>('lastModified')) || new Date(0).toUTCString();

	// Something has changed since we last accessed, display any new notifications
	if (newLastModified !== lastModified) {
		const { showDesktopNotif, playNotifSound } = await optionsStorage.getAll();
		if (showDesktopNotif === true || playNotifSound === true) {
			await checkNotifications(lastModified);
		}

		await localStore.set('lastModified', newLastModified);
	}
}

async function updateNotificationCount() {
	const response = await getNotificationCount();
	const { count, interval, lastModified } = response;

	renderCount(count);
	await scheduleNextAlarm(interval);
	await handleLastModified(lastModified);
}

function handleError(error: unknown) {
	scheduleNextAlarm();
	renderError(error);
}

function handleOfflineStatus() {
	scheduleNextAlarm();
	renderWarning('offline');
}

let pendingUpdate = Promise.resolve();

function update() {
	pendingUpdate = pendingUpdate.then(performUpdate).catch(handleError);
	return pendingUpdate;
}

async function performUpdate() {
	if (navigator.onLine) {
		try {
			await updateNotificationCount();
		} catch (error) {
			handleError(error);
		}
	} else {
		handleOfflineStatus();
	}
}

async function handleBrowserActionClick() {
	await openTab(await getTabUrl());
}

function handleInstalled(details: browser.runtime._OnInstalledDetails) {
	if (details.reason === 'install') {
		browser.runtime.openOptionsPage();
	}
}

function onMessage(message: { action?: string }) {
	if (message.action === 'update') {
		addOptionalHandlers();
		return update();
	}

	return undefined;
}

async function onTabUpdated(
	_tabId: number,
	changeInfo: browser.tabs._OnUpdatedChangeInfo,
	tab: browser.tabs.Tab,
) {
	const { updateCountOnNavigation } = await optionsStorage.getAll();
	if (!updateCountOnNavigation || changeInfo.status !== 'complete' || !tab.url) {
		return;
	}

	if (await isNotificationTargetPage(tab.url)) {
		await delay(1000);
		await update();
	}
}

function onNotificationClick(id: string) {
	openNotification(id);
}

function addOptionalHandlers() {
	if (
		browser.notifications?.onClicked &&
		!browser.notifications.onClicked.hasListener(onNotificationClick)
	) {
		browser.notifications.onClicked.addListener(onNotificationClick);
	}
}

// Event-page listeners must be registered before any asynchronous initialization.
browser.alarms.onAlarm.addListener((alarm) => {
	if (alarm.name === 'update') {
		return update();
	}
});
browser.runtime.onMessage.addListener(onMessage);
browser.storage.onChanged.addListener((changes, area) => {
	if (area === 'local' && (changes.options || changes.repositories)) void update();
});
browser.runtime.onInstalled.addListener(handleInstalled);
browser.runtime.onStartup.addListener(update);
browser.action.onClicked.addListener(handleBrowserActionClick);
browser.permissions.onAdded.addListener(addOptionalHandlers);
browser.tabs.onUpdated.addListener(onTabUpdated);

addOptionalHandlers();
update();
