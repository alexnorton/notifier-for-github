import browser from 'webextension-polyfill';
import delay from 'delay';
import optionsStorage from './options-storage.js';
import localStore from './lib/local-store.js';
import {openTab} from './lib/tabs-service.js';
import {getNotificationCount, getTabUrl} from './lib/api.js';
import {renderCount, renderError, renderWarning} from './lib/badge.js';
import {checkNotifications, openNotification} from './lib/notifications-service.js';
import {isNotificationTargetPage} from './util.js';

async function scheduleNextAlarm(interval) {
	const intervalSetting = await localStore.get('interval') || 60;
	const intervalValue = interval || 60;

	if (intervalSetting !== intervalValue) {
		localStore.set('interval', intervalValue);
	}

	// Delay less than 1 minute will cause a warning
	const delayInMinutes = Math.max(Math.ceil(intervalValue / 60), 1);

	await browser.alarms.clear('update');
	await browser.alarms.create('update', {delayInMinutes});
}

async function handleLastModified(newLastModified) {
	const lastModified = await localStore.get('lastModified') || new Date(0).toUTCString();

	// Something has changed since we last accessed, display any new notifications
	if (newLastModified !== lastModified) {
		const {showDesktopNotif, playNotifSound} = await optionsStorage.getAll();
		if (showDesktopNotif === true || playNotifSound === true) {
			await checkNotifications(lastModified);
		}

		await localStore.set('lastModified', newLastModified);
	}
}

async function updateNotificationCount() {
	const response = await getNotificationCount();
	const {count, interval, lastModified} = response;

	renderCount(count);
	await scheduleNextAlarm(interval);
	await handleLastModified(lastModified);
}

function handleError(error) {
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

function handleInstalled(details) {
	if (details.reason === 'install') {
		browser.runtime.openOptionsPage();
	}
}

function onMessage(message) {
	if (message.action === 'update') {
		addOptionalHandlers();
		return update();
	}

	return undefined;
}

async function onTabUpdated(tabId, changeInfo, tab) {
	const {updateCountOnNavigation} = await optionsStorage.getAll();
	if (!updateCountOnNavigation || changeInfo.status !== 'complete' || !tab.url) {
		return;
	}

	if (await isNotificationTargetPage(tab.url)) {
		await delay(1000);
		await update();
	}
}

function onNotificationClick(id) {
	openNotification(id);
}

function addOptionalHandlers() {
	if (browser.notifications?.onClicked && !browser.notifications.onClicked.hasListener(onNotificationClick)) {
		browser.notifications.onClicked.addListener(onNotificationClick);
	}
}

// Event-page listeners must be registered before any asynchronous initialization.
browser.alarms.onAlarm.addListener(alarm => {
	if (alarm.name === 'update') {
		return update();
	}
});
browser.runtime.onMessage.addListener(onMessage);
browser.runtime.onInstalled.addListener(handleInstalled);
browser.runtime.onStartup.addListener(update);
browser.action.onClicked.addListener(handleBrowserActionClick);
browser.permissions.onAdded.addListener(addOptionalHandlers);
browser.tabs.onUpdated.addListener(onTabUpdated);

addOptionalHandlers();
update();
