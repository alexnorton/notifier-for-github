import repositoriesStorage from '../repositories-storage.ts';
import type { Repository } from '../types.ts';
import { parseFullName, parseLinkHeader } from '../util.ts';
import { makeApiRequest } from './api.ts';

export async function getRepositories(
	repos: Repository[] = [],
	parameters: Record<string, string | number> = {},
): Promise<Repository[]> {
	parameters = {
		page: '1',
		per_page: '100',
		...parameters,
	};
	const { headers, json } = await makeApiRequest<Repository[]>('/user/subscriptions', parameters);
	repos = [...repos, ...json];

	const { next } = parseLinkHeader(headers.get('Link'));
	if (!next) {
		return repos;
	}

	const { searchParams } = new URL(next);
	return getRepositories(repos, {
		page: searchParams.get('page') || '1',
		per_page: searchParams.get('per_page') || '100',
	});
}

export async function listRepositories(update = false) {
	const stored = await repositoriesStorage.getAll();

	const tree = stored;
	if (update || !tree || Object.keys(tree).length <= 0) {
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
