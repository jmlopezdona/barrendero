#!/usr/bin/env node
// @ts-check
// `pnpm release` (add-release-pipeline): builds the installers of this OS for the current
// version and leaves them, renamed, with their SHA-256 checksums in dist/release/<version>/.
//
//   pnpm release                                 every target of this OS
//   pnpm release --only x86_64-pc-windows-msvc   a single target
//   pnpm release --allow-dirty                   with uncommitted changes (to try the script)
//
// The installers are not signed (see docs/02-arquitectura.md §8). The decisions are in
// openspec design D1-D6; the pure logic lives in plan.mjs, tested by plan.test.mjs.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
	INSTALLER_DIRS,
	NOTICES,
	appVersion,
	belongsTo,
	bundleDir,
	checkNotices,
	checksumFileName,
	checksumText,
	missingRustTargets,
	osOf,
	parseArgs,
	planBuilds,
	publishedName
} from './plan.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const WINDOWS = process.platform === 'win32';

/**
 * Runs a command in the repo root and returns its standard output, or throws.
 * @param {string} command
 * @param {string[]} args
 * @param {{ inherit?: boolean, env?: NodeJS.ProcessEnv }} [options]
 */
function run(command, args, options = {}) {
	const spawnOptions = {
		cwd: ROOT,
		env: options.env ?? process.env,
		encoding: /** @type {const} */ ('utf8'),
		stdio: options.inherit
			? /** @type {const} */ ('inherit')
			: /** @type {['ignore', 'pipe', 'pipe']} */ (['ignore', 'pipe', 'pipe'])
	};
	// pnpm is a .cmd script on Windows, which only runs through the shell. Node deprecates
	// passing an argument list with `shell: true` (DEP0190), so the shell gets one command
	// line: the arguments are this script's own targets and flags, with no spaces or quotes.
	const result = WINDOWS
		? spawnSync([command, ...args].join(' '), { ...spawnOptions, shell: true })
		: spawnSync(command, args, spawnOptions);
	if (result.error) {
		throw new Error(`Could not run ${command}: ${result.error.message}`);
	}
	if (result.status !== 0) {
		const detail = options.inherit ? '' : `\n${result.stderr ?? ''}`.trimEnd();
		throw new Error(`${command} ${args.join(' ')} failed (exit ${result.status}).${detail}`);
	}
	return result.stdout ?? '';
}

/** @param {number} bytes */
function megabytes(bytes) {
	return `${(bytes / 1e6).toFixed(1)} MB`;
}

function main() {
	const args = parseArgs(process.argv.slice(2));
	const os = osOf(process.platform);

	// D4: one version, the one of the Cargo workspace, repeated by ui/package.json.
	const version = appVersion(
		readFileSync(join(ROOT, 'Cargo.toml'), 'utf8'),
		readFileSync(join(ROOT, 'ui/package.json'), 'utf8')
	);

	// D3: VITE_BACKEND is read when the UI is built; `mock` would ship the simulated backend.
	if (process.env.VITE_BACKEND !== undefined) {
		throw new Error(
			`VITE_BACKEND is set ("${process.env.VITE_BACKEND}"): unset it before building a release, ` +
				'or the installed app could use the simulated backend.'
		);
	}

	// add-third-party-notices, D5: the notices go inside the app (bundle.resources) and next to it.
	checkNotices(existsSync(join(ROOT, NOTICES)));

	// D3: every installer comes from a commit.
	const dirty = run('git', ['status', '--porcelain']).trim() !== '';
	if (dirty && !args.allowDirty) {
		throw new Error(
			'The git tree has uncommitted changes: commit them first (or pass --allow-dirty to try the script).'
		);
	}
	const commit = run('git', ['rev-parse', '--short', 'HEAD']).trim() + (dirty ? '+dirty' : '');

	// D2: the Rust targets must be installed before building.
	const builds = planBuilds(os, args.only);
	const missing = missingRustTargets(
		builds,
		run('rustup', ['target', 'list', '--installed']).split('\n')
	);
	if (missing.length > 0) {
		throw new Error(
			`Missing Rust targets: ${missing.join(', ')}. Install them with:\n  rustup target add ${missing.join(' ')}`
		);
	}

	console.log(
		`Barrendero ${version} (${commit}) for ${os}: ${builds.map((b) => b.target).join(', ')}`
	);

	// D6: a new run replaces the files of its OS and keeps those of the other machine.
	const out = join(ROOT, 'dist', 'release', version);
	mkdirSync(out, { recursive: true });
	for (const name of readdirSync(out)) {
		if (belongsTo(name, os)) rmSync(join(out, name));
	}

	// The build gets the environment without VITE_BACKEND, whatever happens above.
	const env = { ...process.env };
	delete env.VITE_BACKEND;

	/** @type {{ name: string, sha256: string, size: number }[]} */
	const published = [];
	for (const build of builds) {
		console.log(`\n▶ ${build.target} (${build.bundles.join(', ')})`);
		run(
			'pnpm',
			['tauri', 'build', '--target', build.target, '--bundles', build.bundles.join(','), '--ci'],
			{ inherit: true, env }
		);

		const bundles = join(ROOT, bundleDir(build.target));
		let found = 0;
		for (const dir of INSTALLER_DIRS) {
			const folder = join(bundles, dir);
			if (!existsSync(folder)) continue;
			for (const file of readdirSync(folder)) {
				const name = publishedName(file, version, os);
				if (name === null) continue;
				const target = join(out, name);
				copyFileSync(join(folder, file), target);
				const sha256 = createHash('sha256').update(readFileSync(target)).digest('hex');
				published.push({ name, sha256, size: statSync(target).size });
				found++;
			}
		}
		if (found === 0) {
			throw new Error(`No installer of version ${version} in ${relative(ROOT, bundles)}.`);
		}
	}

	// add-third-party-notices, D5: the notices next to the installers, in the checksums too.
	const notices = join(out, NOTICES);
	copyFileSync(join(ROOT, NOTICES), notices);
	published.push({
		name: NOTICES,
		sha256: createHash('sha256').update(readFileSync(notices)).digest('hex'),
		size: statSync(notices).size
	});

	const sums = checksumFileName(os);
	writeFileSync(join(out, sums), checksumText(published));

	console.log(`\n✔ ${relative(ROOT, out)} (${commit})`);
	for (const file of [...published].sort((a, b) => a.name.localeCompare(b.name))) {
		console.log(`  ${file.name}  ${megabytes(file.size)}`);
	}
	console.log(`  ${sums}`);
}

try {
	main();
} catch (error) {
	// Every failure is a problem to fix before building (or a failed build, whose output is
	// already on screen): the message is enough, without a stack trace.
	console.error(`\n✖ ${error instanceof Error ? error.message : String(error)}`);
	process.exit(1);
}
