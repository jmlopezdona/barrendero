#!/usr/bin/env node
// @ts-check
// `pnpm notices` (add-third-party-notices, D4): writes THIRD-PARTY-NOTICES.md with the licenses of
// what ends up in the app, the Rust crates (cargo about, about.toml and about.hbs) and the npm
// packages of the UI's build (the list the Vite plugin of ui/vite.config.ts leaves).
//
//   pnpm notices            builds the UI and writes the file
//   pnpm notices --check    builds the UI and fails if the file is not up to date (in audit:deps)
//
// Needs cargo-about (`cargo install --locked --features cli cargo-about` or `brew install cargo-about`) and the
// network the first time cargo fetches the crates. The pure logic lives in notices.mjs.

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { composeNotices, normalize, pickLicenseFile } from './notices.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUTPUT = resolve(ROOT, 'THIRD-PARTY-NOTICES.md');
const BUNDLED = resolve(ROOT, 'ui/.svelte-kit/bundled-packages.json');
const STANDARD_TEXTS = resolve(ROOT, 'scripts/licenses/texts');
const WINDOWS = process.platform === 'win32';

const args = process.argv.slice(2);
const check = args.includes('--check');
if (args.some((arg) => arg !== '--check')) {
	console.error('usage: pnpm notices [--check]');
	process.exit(2);
}

/**
 * Runs a command in the repo root and returns its standard output, or exits.
 * @param {string} command
 * @param {string[]} commandArgs
 * @param {string} [cwd]
 */
function run(command, commandArgs, cwd = ROOT) {
	const options = {
		cwd,
		encoding: /** @type {const} */ ('utf8'),
		maxBuffer: 256 * 1024 * 1024,
		stdio: /** @type {['ignore', 'pipe', 'pipe']} */ (['ignore', 'pipe', 'pipe'])
	};
	// pnpm is a .cmd script on Windows, which only runs through the shell (as in release.mjs).
	const result =
		WINDOWS && command === 'pnpm'
			? spawnSync([command, ...commandArgs].join(' '), { ...options, shell: true })
			: spawnSync(command, commandArgs, options);
	if (result.error || result.status !== 0) {
		const hint =
			command === 'cargo' && result.stderr?.includes('no such command')
				? '\nInstall it once: cargo install --locked --features cli cargo-about'
				: '';
		console.error(
			`${command} ${commandArgs.join(' ')} failed: ${result.error?.message ?? result.stderr}${hint}`
		);
		process.exit(1);
	}
	return result.stdout;
}

// The list of bundled packages comes from the production build.
run('pnpm', ['build:ui']);
/** @type {{ name: string, version: string }[]} */
const bundled = JSON.parse(readFileSync(BUNDLED, 'utf8'));

// Folder and license of each package of the UI, from pnpm.
/** @type {Record<string, { name: string, versions: string[], paths: string[], license: string }[]>} */
const listing = JSON.parse(run('pnpm', ['licenses', 'list', '--json'], resolve(ROOT, 'ui')));
const known = Object.values(listing).flat();

const ui = bundled.map(({ name, version }) => {
	const entry = known.find((p) => p.name === name && p.versions.includes(version));
	if (!entry) {
		console.error(`${name}@${version} is bundled but pnpm licenses does not list it`);
		process.exit(1);
	}
	const dir = entry.paths[entry.versions.indexOf(version)] ?? entry.paths[0];
	const file = pickLicenseFile(readdirSync(dir));
	if (file) {
		return {
			name,
			version,
			license: entry.license,
			text: readFileSync(join(dir, file), 'utf8'),
			standard: false
		};
	}
	// No license file: the standard text of its license, kept in scripts/licenses/texts/.
	const standard = join(STANDARD_TEXTS, `${entry.license}.txt`);
	if (!existsSync(standard)) {
		console.error(
			`${name}@${version} has no license file: add the standard text of ${entry.license} to scripts/licenses/texts/${entry.license}.txt`
		);
		process.exit(1);
	}
	return {
		name,
		version,
		license: entry.license,
		text: readFileSync(standard, 'utf8'),
		standard: true
	};
});

const rust = run('cargo', [
	'about',
	'generate',
	'--fail',
	'--locked',
	'--config',
	'about.toml',
	'--manifest-path',
	'src-tauri/Cargo.toml',
	'about.hbs'
]);

const notices = composeNotices({ rust, ui });
if (check) {
	const current = existsSync(OUTPUT) ? normalize(readFileSync(OUTPUT, 'utf8')) : '';
	if (current !== normalize(notices)) {
		console.error(
			'THIRD-PARTY-NOTICES.md is not up to date with the dependencies: run pnpm notices'
		);
		process.exit(1);
	}
	console.log(`notices ok: ${ui.length} UI packages and the Rust crates`);
} else {
	writeFileSync(OUTPUT, notices);
	console.log(`wrote THIRD-PARTY-NOTICES.md: ${ui.length} UI packages and the Rust crates`);
}
