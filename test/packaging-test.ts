import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ZipBuffer } from 'node:zlib';
import { build } from '../scripts/build_review.ts';
import { collectFiles, zipBytes } from '../scripts/package_signing.ts';

test('signing ZIPs are deterministic, sorted, and preserve binary and Unicode contents', () => {
	const files = {
		'z/empty': Buffer.alloc(0),
		'café.txt': Buffer.from('hello '.repeat(100)),
		'a.bin': Buffer.from([0, 255, 1, 128]),
	};
	const bytes = zipBytes(files);
	assert.deepEqual(bytes, zipBytes(Object.fromEntries(Object.entries(files).reverse())));
	const archive = new ZipBuffer(bytes);
	assert.deepEqual([...archive.keys()], Object.keys(files).sort());
	for (const [name, contents] of Object.entries(files)) {
		const entry = archive.get(name);
		assert.deepEqual(entry.contentSync(), contents);
		assert.equal(entry.modified.getFullYear(), 2020);
		assert.equal(entry.modified.getMonth(), 0);
		assert.equal(entry.modified.getDate(), 1);
		assert.equal(entry.mode & 0o777, 0o644);
	}
});

test('source collection includes nested files, skips OS junk, and rejects directory symlinks', async (t) => {
	const directory = await mkdtemp(join(tmpdir(), 'notifier-packaging-'));
	t.after(() => rm(directory, { recursive: true, force: true }));
	await mkdir(join(directory, 'nested'));
	await writeFile(join(directory, 'nested', 'file.ts'), 'export {};');
	await writeFile(join(directory, '.DS_Store'), 'junk');
	assert.deepEqual(await collectFiles(directory, 'source/'), {
		'source/nested/file.ts': Buffer.from('export {};'),
	});
	await symlink(join(directory, 'nested'), join(directory, 'link'));
	await assert.rejects(collectFiles(directory), /Refusing to package symlink/);
});

test('review builds reject missing or blank public client IDs before invoking npm', () => {
	for (const clientId of [undefined, null, 42, '', '  ']) {
		assert.throws(() => build(clientId), /nonempty public OAuth client ID/);
	}
});
