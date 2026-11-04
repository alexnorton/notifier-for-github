import { getNotifications, getTabUrl } from './api.ts';
import { getNotificationReasonText } from './defaults.ts';
import delay from './delay.ts';

export async function openNotification(id: string) {
	await browser.notifications.clear(id);
	return browser.tabs.create({ url: await getTabUrl() });
}

export async function checkNotifications(lastModified: string) {
	try {
		if (!(await browser.permissions.contains({ permissions: ['notifications'] }))) return;
		for (const notification of await getNotifications(lastModified)) {
			await browser.notifications.create(`github-notifier-${notification.id}`, {
				title: notification.subject.title,
				iconUrl: browser.runtime.getURL('icon-github.svg'),
				type: 'basic',
				message: notification.repository.full_name,
				contextMessage: getNotificationReasonText(notification.reason),
			});
			// Firefox can drop notifications created in rapid succession.
			await delay(50);
		}
	} catch (error) {
		console.error(error);
	}
}
