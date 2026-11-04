import { element } from './lib/dom.ts';
import localStore from './lib/local-store.ts';
import { listRepositories } from './lib/repositories-service.ts';
import optionsStorage from './options-storage.ts';
import repositoriesStorage from './repositories-storage.ts';
import type { Authorization } from './types.ts';

const form = element<HTMLFormElement>('#repositories-form');
const button = element<HTMLElement>('#reload-repositories');
const errorMessage = element<HTMLElement>('#error-message');
const wrapper = element<HTMLElement>('.repo-wrapper');

button.addEventListener('click', (event) => {
	event.preventDefault();
	if (!button.classList.contains('loading')) void init(true);
});

export default async function init(update = false) {
	const { filterNotifications } = await optionsStorage.getAll();
	form.classList.toggle('hidden', !filterNotifications);
	if (!filterNotifications) return;
	button.classList.add('loading');
	errorMessage.classList.add('hidden');
	try {
		const tree = await listRepositories(update);
		const login = (await localStore.get<Authorization>('auth'))?.login;
		wrapper.replaceChildren();
		for (const owner of Object.keys(tree).sort((a, b) =>
			a === login ? -1 : b === login ? 1 : a.localeCompare(b),
		)) {
			const details = document.createElement('details');
			const summary = document.createElement('summary');
			const label = document.createElement('label');
			const parent = document.createElement('input');
			parent.type = 'checkbox';
			parent.name = owner;
			const count = document.createElement('span');
			count.className = 'count small';
			label.append(parent, ` ${owner} `, count);
			summary.append(label);
			const list = document.createElement('ul');
			const children: HTMLInputElement[] = [];
			function checkState() {
				const checked = children.filter((input) => input.checked).length;
				parent.checked = checked === children.length;
				parent.indeterminate = checked > 0 && checked < children.length;
				count.textContent = `(${checked}/${children.length})`;
			}
			async function save() {
				checkState();
				await repositoriesStorage.set({
					[owner]: Object.fromEntries(children.map((input) => [input.name, input.checked])),
				});
			}
			parent.addEventListener('change', () => {
				for (const input of children) input.checked = parent.checked;
				void save().catch(console.error);
			});
			for (const repo of Object.keys(tree[owner]).sort()) {
				const item = document.createElement('li');
				const label = document.createElement('label');
				const input = document.createElement('input');
				input.type = 'checkbox';
				input.name = repo;
				input.checked = tree[owner][repo];
				input.addEventListener('change', () => {
					void save().catch(console.error);
				});
				children.push(input);
				label.append(input, ` ${repo}`);
				item.append(label);
				list.append(item);
			}
			checkState();
			details.append(summary, list);
			wrapper.append(details);
		}
	} catch (error) {
		errorMessage.textContent = `Loading repositories failed: ${error instanceof Error ? error.message : String(error)}`;
		errorMessage.classList.remove('hidden');
	} finally {
		button.classList.remove('loading');
	}
}
