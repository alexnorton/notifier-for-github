const errors: Record<string, [string, string]> = {
	'missing token': ['X', 'Connect to GitHub in the extension options'],
	reconnect: ['?', 'Reconnect to GitHub in the extension options'],
	forbidden: [
		'?',
		'GitHub denied access: check OAuth scopes, organization approval, SSO, or rate limits',
	],
	'server error': ['?', 'GitHub having issues serving requests'],
	'client error': ['!', 'GitHub rejected the request; check the extension options'],
	'network error': ['?', 'You have to be connected to the Internet'],
	'parse error': ['?', 'Unable to handle server response'],
};

function render(text: string, color: [number, number, number, number], title: string) {
	browser.action.setBadgeText({ text });
	browser.action.setBadgeBackgroundColor({ color });
	browser.action.setTitle({ title });
}

export function renderCount(count: number) {
	render(
		count === 0 ? '' : count > 9999 ? '∞' : String(count),
		[3, 102, 214, 255],
		'Notifier for GitHub',
	);
}

export function renderError(error: unknown) {
	const key = error instanceof Error ? error.message : '';
	const [symbol, title] = Object.hasOwn(errors, key) ? errors[key] : ['?', 'Unknown error'];
	render(symbol, [203, 36, 49, 255], title);
}

export function renderOffline() {
	render('off', [245, 159, 0, 255], 'No Internet connection');
}
