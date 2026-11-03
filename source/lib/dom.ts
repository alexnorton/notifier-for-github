export function element<T extends HTMLElement>(selector: string): T {
	const result = document.querySelector<T>(selector);
	if (!result) throw new Error(`Missing options element: ${selector}`);
	return result;
}
