import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url));

export function build(clientId: unknown) {
	if (typeof clientId !== 'string' || !clientId.trim()) {
		throw new Error('A nonempty public OAuth client ID is required');
	}
	execFileSync('npm', ['run', 'build'], {
		cwd: root,
		env: { ...process.env, GITHUB_OAUTH_APP_CLIENT_ID: clientId },
		stdio: 'inherit',
	});
}

if (import.meta.main) {
	const configPath = new URL('../review-config.json', import.meta.url);
	let config: { githubOAuthAppClientId?: unknown };
	try {
		config = JSON.parse(readFileSync(configPath, 'utf8'));
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
		throw new Error(
			'Run this script from the signing source archive, which contains review-config.json.',
		);
	}
	execFileSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: root, stdio: 'inherit' });
	build(config.githubOAuthAppClientId);
}
