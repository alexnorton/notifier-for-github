export const notificationReasons: Record<string, string> = {
	subscribed: 'You are watching the repository',
	manual: 'You are subscribed to this thread',
	author: 'You created this thread',
	comment: 'You commented on this thread',
	mention: 'New updates from thread',
	team_mention: 'New updates from thread',
	state_change: 'Thread status changed',
	assign: 'You were assigned to the thread',
	security_alert: 'New security vulnerability found',
	invitation: 'You accepted an invitation',
	review_requested: 'PR Review Requested',
};

export const errorTitles: Record<string, string> = {
	'missing token': 'Connect to GitHub in the extension options',
	reconnect: 'Reconnect to GitHub in the extension options',
	forbidden: 'GitHub denied access: check OAuth scopes, organization approval, SSO, or rate limits',
	'server error': 'GitHub having issues serving requests',
	'client error': 'GitHub rejected the request; check the extension options',
	'network error': 'You have to be connected to the Internet',
	'parse error': 'Unable to handle server response',
	default: 'Unknown error',
};

export const errorSymbols: Record<string, string> = {
	'missing token': 'X',
	'client error': '!',
	default: '?',
};

export const warningTitles: Record<string, string> = {
	default: 'Unknown warning',
	offline: 'No Internet connection',
};

export const warningSymbols: Record<string, string> = {
	default: 'warn',
	offline: 'off',
};

export const colors: Record<string, [number, number, number, number]> = {
	default: [3, 102, 214, 255],
	error: [203, 36, 49, 255],
	warning: [245, 159, 0, 255],
};

export function getBadgeDefaultColor() {
	return colors.default;
}

export function getBadgeErrorColor() {
	return colors.error;
}

export function getBadgeWarningColor() {
	return colors.warning;
}

function text(messages: Record<string, string>, key: string) {
	return Object.hasOwn(messages, key) ? messages[key] : messages.default || '';
}

export function getWarningTitle(warning: string) {
	return text(warningTitles, warning);
}

export function getWarningSymbol(warning: string) {
	return text(warningSymbols, warning);
}

export function getErrorTitle(error: unknown) {
	return text(errorTitles, error instanceof Error ? error.message : '');
}

export function getErrorSymbol(error: unknown) {
	return text(errorSymbols, error instanceof Error ? error.message : '');
}

export function getNotificationReasonText(reason: string) {
	return text(notificationReasons, reason);
}

export const defaultTitle = 'Notifier for GitHub';
