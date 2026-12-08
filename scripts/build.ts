import { watch } from 'node:fs';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { loadEnvFile } from 'node:process';
import { build } from 'esbuild';

try {
	loadEnvFile('.env');
} catch (error) {
	if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}

await rm('distribution', { recursive: true, force: true });
await mkdir('distribution', { recursive: true });

async function compile() {
	const manifest = JSON.parse(await readFile('source/manifest.json', 'utf8'));
	const { version } = JSON.parse(await readFile('package.json', 'utf8'));
	manifest.version = version;
	await build({
		entryPoints: ['source/background.ts', 'source/options.ts'],
		outdir: 'distribution',
		bundle: true,
		format: 'iife',
		target: `firefox${Number.parseInt(manifest.browser_specific_settings.gecko.strict_min_version, 10)}`,
		define: {
			'process.env.GITHUB_OAUTH_APP_CLIENT_ID': JSON.stringify(
				process.env.GITHUB_OAUTH_APP_CLIENT_ID || '',
			),
		},
		legalComments: 'eof',
		logLevel: 'info',
	});
	for (const file of ['options.html', 'options.css', 'icon.svg', 'icon-github.svg']) {
		await cp(`source/${file}`, `distribution/${file}`, { recursive: true });
	}
	await writeFile('distribution/manifest.json', `${JSON.stringify(manifest, null, '\t')}\n`);
	for (const file of ['license', 'PRIVACY.md']) await cp(file, `distribution/${file}`);
}

await compile();
if (process.argv.includes('--watch')) {
	// Watch static files as well as imports. Queue builds to avoid overlapping writes.
	let queued = Promise.resolve();
	let timer: ReturnType<typeof setTimeout>;
	watch('source', { recursive: true }, () => {
		clearTimeout(timer);
		timer = setTimeout(() => {
			queued = queued.then(compile).catch(console.error);
		}, 50);
	});
}
