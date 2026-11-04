import repositoriesStorage from '../repositories-storage.ts';
import type { Repository } from '../types.ts';
import { parseFullName, parseLinkHeader } from '../util.ts';
import { makeApiRequest } from './api.ts';

export async function getRepositories() {
	const repos: Repository[] = [];
	let page = '1';
	let perPage = '100';
	while (true) {
		const { headers, json } = await makeApiRequest<Repository[]>('/user/subscriptions', {
			page,
			per_page: perPage,
		});
		repos.push(...json);
		const { next } = parseLinkHeader(headers.get('Link'));
		if (!next) return repos;
		const { searchParams } = new URL(next);
		page = searchParams.get('page') || '1';
		perPage = searchParams.get('per_page') || '100';
	}
}

export async function listRepositories(update = false) {
	const stored = await repositoriesStorage.getAll();

	const tree = stored;
	if (update || Object.keys(tree).length === 0) {
		const fetched = await getRepositories();
		for (const { full_name } of fetched) {
			const { owner, repository } = parseFullName(full_name);
			tree[owner] = tree[owner] || {};
			tree[owner][repository] = Boolean(stored[owner]?.[repository]);
		}
		await repositoriesStorage.set(tree);
	}

	return tree;
}
