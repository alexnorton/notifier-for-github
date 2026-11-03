import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { arch, release, type } from 'node:os';
import { join } from 'node:path';
import { loadEnvFile } from 'node:process';
import { createZipArchiveSync, ZipEntry } from 'node:zlib';
import { build, root } from './build_review.ts';

export function zipBytes(files: Record<string, Buffer>) {
	// ZIP timestamps have no time zone; use the same local date everywhere.
	const entries = Object.keys(files)
		.sort()
		.map((name) =>
			ZipEntry.createSync(name, files[name], { modified: new Date(2020, 0, 1), mode: 0o644 }),
		);
	return Buffer.concat([...createZipArchiveSync(entries)]);
}

export async function collectFiles(
	directory: string,
	prefix = '',
): Promise<Record<string, Buffer>> {
	const files: Record<string, Buffer> = {};
	for (const entry of await readdir(directory, { withFileTypes: true })) {
		if (entry.name === '.DS_Store' || entry.name === '__pycache__') continue;
		const path = join(directory, entry.name);
		const name = `${prefix}${entry.name}`;
		if (entry.isSymbolicLink()) throw new Error(`Refusing to package symlink: ${path}`);
		if (entry.isDirectory()) Object.assign(files, await collectFiles(path, `${name}/`));
		else if (entry.isFile()) files[name] = await readFile(path);
	}
	return files;
}

function json(value: unknown) {
	return Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
}

async function main() {
	process.chdir(root);
	try {
		loadEnvFile('.env');
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
	}
	// Only the public ID is packaged. Never copy the original .env.
	const clientId = process.env.GITHUB_OAUTH_APP_CLIENT_ID;
	build(clientId);
	execFileSync(
		'npm',
		['exec', '--', 'addons-linter', 'distribution', '--self-hosted', '--warnings-as-errors'],
		{ stdio: 'inherit' },
	);

	const { version } = JSON.parse(await readFile('distribution/manifest.json', 'utf8'));
	const output = `artifacts/signing/${version}`;
	await mkdir(output, { recursive: true });
	const prefix = `notifier-for-github-oauth-${version}`;
	const extensionName = `${prefix}-unsigned.zip`;
	const sourceName = `${prefix}-sources.zip`;
	const extension = zipBytes(await collectFiles('distribution'));

	// Allowlist sources to exclude credentials, browser data and generated files.
	const sources: Record<string, Buffer> = {};
	for (const directory of ['source', 'test', 'scripts']) {
		Object.assign(sources, await collectFiles(directory, `${directory}/`));
	}
	for (const file of [
		'package.json',
		'package-lock.json',
		'tsconfig.json',
		'biome.json',
		'.node-version',
		'.editorconfig',
		'.env.example',
		'license',
		'readme.md',
		'PRIVACY.md',
		'REVIEW_BUILD.md',
	])
		sources[file] = await readFile(file);
	sources['review-config.json'] = json({ githubOAuthAppClientId: clientId });
	sources['build-info.json'] = json({
		version,
		node: process.version,
		npm: execFileSync('npm', ['--version'], { encoding: 'utf8' }).trim(),
		system: type(),
		systemRelease: release(),
		architecture: arch(),
	});
	const source = zipBytes(sources);
	await writeFile(`${output}/${extensionName}`, extension);
	await writeFile(`${output}/${sourceName}`, source);
	await writeFile(`${output}/PRIVACY.md`, sources['PRIVACY.md']);
	await writeFile(
		`${output}/REVIEWER_NOTES.md`,
		'Unlisted personal OAuth fork of sindresorhus/notifier-for-github.\n\n' +
			'Attach the matching source ZIP. Build instructions: REVIEW_BUILD.md.\n' +
			'The included public OAuth client ID needs no secret. To test, use your\n' +
			'own GitHub account with Connect to GitHub in the extension options.\n' +
			'The default scope is notifications; repo access is optional.\n' +
			'See PRIVACY.md for authentication, GitHub requests, and local storage.\n',
	);
	const sums = [
		[extensionName, extension],
		[sourceName, source],
	] as const;
	await writeFile(
		`${output}/SHA256SUMS`,
		sums
			.map(([name, data]) => `${createHash('sha256').update(data).digest('hex')}  ${name}\n`)
			.join(''),
	);
	console.log(`Prepared unsigned signing files in ${output}`);
	console.log(`Extension upload: ${extensionName}`);
	console.log(`Source upload: ${sourceName}`);
}

if (import.meta.main) await main();
