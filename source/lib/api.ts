import optionsStorage from '../options-storage.ts';
import type { GitHubNotification } from '../types.ts';
import { getAccessToken } from './auth.ts';
import { githubApiOrigin, githubOrigin } from './github.ts';

export async function getTabUrl() {
	const { onlyParticipating } = await optionsStorage.getAll();
	const useParticipating = onlyParticipating ? '/participating' : '';

	return `${githubOrigin}/notifications${useParticipating}`;
}

async function getNotificationResponse({ page = 1, maxItems = 50, lastModified = '' } = {}) {
	const { onlyParticipating } = await optionsStorage.getAll();
	const url = new URL('/notifications', githubApiOrigin);
	url.searchParams.set('page', String(page));
	url.searchParams.set('per_page', String(maxItems));
	if (onlyParticipating) url.searchParams.set('participating', 'true');
	if (lastModified) url.searchParams.set('since', lastModified);
	const token = await getAccessToken();
	let response: Response;
	try {
		response = await fetch(url.href, {
			headers: { Authorization: `Bearer ${token}` },
			signal: AbortSignal.timeout(15_000),
		});
	} catch (error) {
		console.error(error);
		throw new Error('network error');
	}

	const { status, headers } = response;

	if (status >= 500) {
		throw new Error('server error');
	}

	if (status === 401) {
		throw new Error('reconnect');
	}

	if (status === 403) {
		throw new Error('forbidden');
	}

	if (status >= 400) {
		throw new Error('client error');
	}

	try {
		const json = (await response.json()) as GitHubNotification[];
		return {
			headers,
			json,
		};
	} catch {
		throw new Error('parse error');
	}
}

export async function getNotifications(lastModified = '') {
	const notifications: GitHubNotification[] = [];
	let page = 1;
	let maxItems = 50;
	while (true) {
		const { headers, json } = await getNotificationResponse({ page, maxItems, lastModified });
		notifications.push(...json);
		const { next } = parseLinkHeader(headers.get('Link'));
		if (!next) return notifications;
		const { searchParams } = new URL(next);
		page = Number(searchParams.get('page'));
		maxItems = Number(searchParams.get('per_page') || maxItems);
	}
}

export async function getNotificationCount() {
	const { headers, json: notifications } = await getNotificationResponse({ maxItems: 1 });

	const interval = Number(headers.get('X-Poll-Interval'));
	const lastModified = new Date(headers.get('Last-Modified') || 0).toUTCString();
	const { last } = parseLinkHeader(headers.get('Link'));
	// With one notification per page, the last page number is the total count.
	const count = last ? Number(new URL(last).searchParams.get('page')) : notifications.length;

	return {
		count,
		interval,
		lastModified,
	};
}

function parseLinkHeader(header: string | null) {
	const links: Record<string, string> = {};
	for (const part of (header || '').split(',')) {
		const [sectionUrl = '', sectionName = ''] = part.split(';');
		const url = sectionUrl.replace(/<(.+)>/, '$1').trim();
		const name = sectionName.replace(/rel="(.+)"/, '$1').trim();
		if (name && url) {
			links[name] = url;
		}
	}

	return links;
}
