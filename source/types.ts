export interface Options {
	playNotifSound: boolean;
	showDesktopNotif: boolean;
	onlyParticipating: boolean;
	reuseTabs: boolean;
	updateCountOnNavigation: boolean;
	filterNotifications: boolean;
}

export type Repositories = Record<string, Record<string, boolean>>;

export interface User {
	login: string;
}

export interface Repository {
	full_name: string;
	html_url: string;
}

export interface GitHubNotification {
	id: string;
	subject: { title: string; url: string | null; type: string };
	repository: Repository;
	reason: string;
	updated_at: string;
	last_read_at: string | null;
}

export interface TokenResponse {
	access_token: string;
	scope?: string;
	refresh_token?: string;
	expires_in?: number;
	refresh_token_expires_in?: number;
}

export interface Authorization {
	accessToken: string;
	refreshToken?: string;
	expiresAt?: number;
	refreshExpiresAt?: number;
	scope: string;
	login: string;
}
