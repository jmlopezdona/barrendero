#!/usr/bin/env node
// @ts-check
// Part of `pnpm audit:deps` (prepare-public-release, D3): fails if a package of the UI has a
// license that is not in the `allow` list of deny.toml (or in EXTRA of licenses.mjs).

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseAllowList, violations } from './licenses.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const WINDOWS = process.platform === 'win32';

const args = ['licenses', 'list', '--json'];
const options = {
	cwd: resolve(ROOT, 'ui'),
	encoding: /** @type {const} */ ('utf8'),
	maxBuffer: 64 * 1024 * 1024
};
// pnpm is a .cmd script on Windows, which only runs through the shell (as in release.mjs).
const result = WINDOWS
	? spawnSync(['pnpm', ...args].join(' '), { ...options, shell: true })
	: spawnSync('pnpm', args, options);
if (result.error || result.status !== 0) {
	console.error(`pnpm ${args.join(' ')} failed: ${result.error?.message ?? result.stderr}`);
	process.exit(1);
}

const allow = parseAllowList(readFileSync(resolve(ROOT, 'deny.toml'), 'utf8'));
const listing = JSON.parse(result.stdout);
const found = violations(listing, allow);
const total = Object.values(listing).reduce((n, packages) => n + packages.length, 0);
if (found.length > 0) {
	console.error('UI packages with a license not allowed (see deny.toml and scripts/licenses/):');
	for (const v of found) {
		console.error(`  ${v.name}@${v.version}: ${v.license}`);
	}
	process.exit(1);
}
console.log(`licenses ok: ${total} UI packages`);
