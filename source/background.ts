import { getNotificationCount } from './lib/api.ts';
import { renderCount, renderError, renderOffline } from './lib/badge.ts';
import localStore from './lib/local-store.ts';
import { checkNotifications, openInbox, openNotification } from './lib/notifications-service.ts';
import optionsStorage from './options-storage.ts';

async function scheduleNextAlarm(interval = 60) {
	// Firefox alarms have a minimum one-minute delay.
	const delayInMinutes = Math.max(Math.ceil((interval || 60) / 60), 1);

	await browser.alarms.clear('update');
	await browser.alarms.create('update', { delayInMinutes });
}

let pendingUpdate = Promise.resolve();

function update() {
	pendingUpdate = pendingUpdate.then(performUpdate);
	return pendingUpdate;
}

async function performUpdate() {
	try {
		if (!navigator.onLine) {
			renderOffline();
			await scheduleNextAlarm();
			return;
		}
		const { count, interval, lastModified } = await getNotificationCount();
		renderCount(count);
		await scheduleNextAlarm(interval);
		const previous = (await localStore.get<string>('lastModified')) || new Date(0).toUTCString();
		if (lastModified !== previous) {
			const { showDesktopNotif } = await optionsStorage.getAll();
			if (showDesktopNotif) await checkNotifications(previous);
			await localStore.set('lastModified', lastModified);
		}
	} catch (error) {
		renderError(error);
		await scheduleNextAlarm();
	}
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

function addOptionalHandlers() {
	if (
		browser.notifications?.onClicked &&
		!browser.notifications.onClicked.hasListener(openNotification)
	) {
		browser.notifications.onClicked.addListener(openNotification);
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
	if (area === 'local' && changes.options) void update();
});
browser.runtime.onInstalled.addListener(handleInstalled);
browser.runtime.onStartup.addListener(update);
browser.action.onClicked.addListener(openInbox);
browser.permissions.onAdded.addListener(addOptionalHandlers);

addOptionalHandlers();
update();
