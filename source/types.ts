export interface Options {
	showDesktopNotif: boolean;
	onlyParticipating: boolean;
}

export interface User {
	login: string;
}

export interface GitHubNotification {
	id: string;
	subject: { title: string };
	repository: { full_name: string };
	reason: string;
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
	login: string;
}
