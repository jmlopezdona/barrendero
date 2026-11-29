// @ts-check
// Tests of the pure logic of `pnpm release` (add-release-pipeline, D7). Run with
// `node --test scripts/` (part of `pnpm test`).

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
	NOTICES,
	appVersion,
	belongsTo,
	bundleDir,
	cargoWorkspaceVersion,
	checkNotices,
	checkVersion,
	checksumFileName,
	checksumText,
	missingRustTargets,
	osOf,
	parseArgs,
	planBuilds,
	publishedName
} from './plan.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

describe('planBuilds', () => {
	it('builds a universal app and dmg on macOS', () => {
		assert.deepEqual(
			planBuilds('macos').map((b) => [b.target, b.bundles]),
			[['universal-apple-darwin', ['app', 'dmg']]]
		);
	});

	it('builds only the NSIS .exe for x64 on Windows (no MSI, no ARM64)', () => {
		assert.deepEqual(
			planBuilds('windows').map((b) => [b.target, b.arch, b.bundles]),
			[['x86_64-pc-windows-msvc', 'x64', ['nsis']]]
		);
	});

	it('keeps a single build with --only', () => {
		const builds = planBuilds('windows', 'x86_64-pc-windows-msvc');
		assert.deepEqual(
			builds.map((b) => b.target),
			['x86_64-pc-windows-msvc']
		);
	});

	it('rejects an --only target that is not of this OS', () => {
		assert.throws(() => planBuilds('macos', 'x86_64-pc-windows-msvc'), /not a release target/);
	});

	it('only ships from macOS and Windows', () => {
		assert.equal(osOf('darwin'), 'macos');
		assert.equal(osOf('win32'), 'windows');
		assert.throws(() => osOf('linux'), /macOS or Windows/);
	});

	it('puts the bundles under target/<target>/release/bundle', () => {
		assert.equal(
			bundleDir('universal-apple-darwin'),
			'target/universal-apple-darwin/release/bundle'
		);
	});
});

describe('missingRustTargets', () => {
	it('needs both Apple targets for the universal build', () => {
		assert.deepEqual(missingRustTargets(planBuilds('macos'), ['aarch64-apple-darwin', '']), [
			'x86_64-apple-darwin'
		]);
	});

	it('needs nothing when every target is installed', () => {
		const installed = ['x86_64-pc-windows-msvc'];
		assert.deepEqual(missingRustTargets(planBuilds('windows'), installed), []);
	});
});

describe('version', () => {
	it('accepts MAJOR.MINOR.PATCH', () => {
		assert.equal(checkVersion('0.1.0'), '0.1.0');
		assert.equal(checkVersion('12.0.3'), '12.0.3');
	});

	for (const bad of ['0.1.0-beta', '0.1', 'v0.1.0', '01.0.0', '']) {
		it(`rejects "${bad}"`, () => {
			assert.throws(() => checkVersion(bad), /MAJOR\.MINOR\.PATCH/);
		});
	}

	it('reads the version of [workspace.package], not of a dependency', () => {
		const cargo = [
			'[workspace]',
			'members = ["a"]',
			'',
			'[workspace.package]',
			'edition = "2024"',
			'version = "1.2.3"',
			'',
			'[workspace.dependencies]',
			'tauri = { version = "2.12" }'
		].join('\n');
		assert.equal(cargoWorkspaceVersion(cargo), '1.2.3');
	});

	it('fails when Cargo.toml and ui/package.json disagree', () => {
		const cargo = '[workspace.package]\nversion = "0.2.0"\n';
		assert.throws(() => appVersion(cargo, '{"version": "0.1.0"}'), /must match/);
		assert.equal(appVersion(cargo, '{"version": "0.2.0"}'), '0.2.0');
	});

	it('is the same in Cargo.toml and ui/package.json of this repo', () => {
		const cargo = readFileSync(resolve(ROOT, 'Cargo.toml'), 'utf8');
		const ui = readFileSync(resolve(ROOT, 'ui/package.json'), 'utf8');
		assert.match(appVersion(cargo, ui), /^\d+\.\d+\.\d+$/);
	});
});

describe('publishedName', () => {
	const cases = [
		['Barrendero_0.1.0_universal.dmg', 'macos', 'Barrendero_0.1.0_macos_universal.dmg'],
		['Barrendero_0.1.0_x64-setup.exe', 'windows', 'Barrendero_0.1.0_windows_x64-setup.exe']
	];
	for (const [tauri, os, published] of cases) {
		it(`${tauri} → ${published}`, () => {
			assert.equal(publishedName(tauri, '0.1.0', /** @type {any} */ (os)), published);
		});
	}

	for (const other of [
		'Barrendero_0.0.1_universal.dmg',
		'Barrendero_0.1.0_x64-setup.nsi',
		'Barrendero_0.1.0_universal.dmg.sig',
		'bundle_dmg.sh',
		'Barrendero_0.1.0_x64.msi',
		'Barrendero_0.1.0_x64_en-US.msi'
	]) {
		it(`ignores ${other}`, () => {
			assert.equal(publishedName(other, '0.1.0', 'windows'), null);
		});
	}

	it('does not read the dots of the version as wildcards', () => {
		assert.equal(publishedName('Barrendero_0x1y0_universal.dmg', '0.1.0', 'macos'), null);
	});
});

describe('checksums', () => {
	it('writes one shasum line per file, sorted by name', () => {
		const text = checksumText([
			{ name: 'b.exe', sha256: 'bb' },
			{ name: 'a.msi', sha256: 'aa' }
		]);
		assert.equal(text, 'aa  a.msi\nbb  b.exe\n');
	});

	it('names the file after the OS so both machines can share a folder', () => {
		assert.equal(checksumFileName('macos'), 'SHA256SUMS-macos.txt');
		assert.equal(checksumFileName('windows'), 'SHA256SUMS-windows.txt');
	});

	it('replaces only the files of its own OS', () => {
		assert.ok(belongsTo('Barrendero_0.1.0_windows_x64-setup.exe', 'windows'));
		assert.ok(belongsTo('SHA256SUMS-windows.txt', 'windows'));
		assert.ok(!belongsTo('Barrendero_0.1.0_macos_universal.dmg', 'windows'));
		assert.ok(!belongsTo('SHA256SUMS-macos.txt', 'windows'));
	});
});

describe('third-party notices', () => {
	it('publishes the notices of the repo root, shared by both OS', () => {
		assert.equal(NOTICES, 'THIRD-PARTY-NOTICES.md');
		assert.ok(existsSync(resolve(ROOT, NOTICES)));
		assert.ok(!belongsTo(NOTICES, 'macos'));
		assert.ok(!belongsTo(NOTICES, 'windows'));
	});

	it('lists them in the checksums next to the installers', () => {
		const text = checksumText([
			{ name: 'Barrendero_0.9.0_macos_universal.dmg', sha256: 'aa' },
			{ name: NOTICES, sha256: 'bb' }
		]);
		assert.equal(text, `aa  Barrendero_0.9.0_macos_universal.dmg\nbb  ${NOTICES}\n`);
	});

	it('stops before building when the file is missing', () => {
		assert.throws(
			() => checkNotices(false),
			/THIRD-PARTY-NOTICES\.md is missing: run pnpm notices/
		);
		assert.doesNotThrow(() => checkNotices(true));
	});
});

describe('parseArgs', () => {
	it('defaults to every build on a clean tree', () => {
		assert.deepEqual(parseArgs([]), { allowDirty: false });
	});

	it('reads --only in both forms and --allow-dirty', () => {
		assert.deepEqual(parseArgs(['--only', 'x', '--allow-dirty']), {
			only: 'x',
			allowDirty: true
		});
		assert.deepEqual(parseArgs(['--only=y']), { only: 'y', allowDirty: false });
	});

	it('rejects unknown arguments and --only without a value', () => {
		assert.throws(() => parseArgs(['--sign']), /Unknown argument/);
		assert.throws(() => parseArgs(['--only']), /needs a Rust target/);
		assert.throws(() => parseArgs(['--only', '--allow-dirty']), /needs a Rust target/);
	});
});
