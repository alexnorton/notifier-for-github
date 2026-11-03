import type { User } from '../types.ts';
import { makeApiRequest } from './api.ts';
import localStore from './local-store.ts';

export async function getUser(update = false) {
	let user = await localStore.get<User>('user');
	if (update || !user) {
		const { json } = await makeApiRequest<User>('/user');
		await localStore.set('user', json);
		user = json;
	}

	return user;
}
