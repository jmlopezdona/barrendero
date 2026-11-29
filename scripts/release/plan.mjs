// @ts-check
// Pure logic of `pnpm release` (add-release-pipeline, D2-D6): which builds run on each OS,
// how the installers are renamed and the checksum file. No side effects: release.mjs runs
// the processes and touches the disk; plan.test.mjs tests this module.

/** @typedef {'macos' | 'windows'} Os */
/** @typedef {'app' | 'dmg' | 'nsis'} Bundle */
/**
 * @typedef {object} Build
 * @property {string} target Rust target passed to `tauri build --target`.
 * @property {string} arch Architecture label used in the installer names.
 * @property {Bundle[]} bundles Bundles passed to `tauri build --bundles`.
 * @property {string[]} rustTargets Rust targets that must be installed with rustup.
 */

/** @type {Record<Os, Build[]>} */
export const BUILDS = {
	macos: [
		{
			target: 'universal-apple-darwin',
			arch: 'universal',
			bundles: ['app', 'dmg'],
			rustTargets: ['aarch64-apple-darwin', 'x86_64-apple-darwin']
		}
	],
	windows: [
		{
			target: 'x86_64-pc-windows-msvc',
			arch: 'x64',
			// Only the NSIS .exe: per user, no administrator, both languages in one file.
			bundles: ['nsis'],
			rustTargets: ['x86_64-pc-windows-msvc']
		}
	]
};

/** Product name, as in `productName` of tauri.conf.json and in the installer names. */
export const PRODUCT = 'Barrendero';

/**
 * The OS of a `process.platform` value, or an error for the ones Barrendero does not ship.
 * @param {string} platform
 * @returns {Os}
 */
export function osOf(platform) {
	if (platform === 'darwin') return 'macos';
	if (platform === 'win32') return 'windows';
	throw new Error(`Releases are built on macOS or Windows, not on "${platform}".`);
}

/**
 * The builds to run on `os`: all of them, or only the one whose target is `only`.
 * @param {Os} os
 * @param {string} [only]
 * @returns {Build[]}
 */
export function planBuilds(os, only) {
	const builds = BUILDS[os];
	if (only === undefined) return builds;
	const build = builds.find((b) => b.target === only);
	if (!build) {
		const valid = builds.map((b) => b.target).join(', ');
		throw new Error(`--only ${only} is not a release target on ${os} (valid: ${valid}).`);
	}
	return [build];
}

/**
 * Rust targets the builds need that are not in `installed` (the lines of
 * `rustup target list --installed`).
 * @param {Build[]} builds
 * @param {string[]} installed
 * @returns {string[]}
 */
export function missingRustTargets(builds, installed) {
	const have = new Set(installed.map((t) => t.trim()).filter(Boolean));
	const needed = [...new Set(builds.flatMap((b) => b.rustTargets))];
	return needed.filter((t) => !have.has(t));
}

const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

/**
 * Throws unless `version` is a plain `MAJOR.MINOR.PATCH`: Windows stores the version of the
 * executable and the installer as numbers, so a pre-release suffix has nowhere to go.
 * @param {string} version
 * @returns {string}
 */
export function checkVersion(version) {
	if (!VERSION.test(version)) {
		throw new Error(`Version "${version}" must be MAJOR.MINOR.PATCH with no suffix.`);
	}
	return version;
}

/**
 * The `version` of `[workspace.package]` in the root Cargo.toml.
 * @param {string} cargoToml
 * @returns {string}
 */
export function cargoWorkspaceVersion(cargoToml) {
	const section = cargoToml.split(/^\[/m).find((s) => s.startsWith('workspace.package]'));
	const match = section?.match(/^version\s*=\s*"([^"]*)"/m);
	if (!match) throw new Error('No version in [workspace.package] of Cargo.toml.');
	return match[1];
}

/**
 * The app version: the one of the Cargo workspace, which ui/package.json must repeat (D4).
 * @param {string} cargoToml
 * @param {string} uiPackageJson
 * @returns {string}
 */
export function appVersion(cargoToml, uiPackageJson) {
	const cargo = cargoWorkspaceVersion(cargoToml);
	const ui = JSON.parse(uiPackageJson).version;
	if (ui !== cargo) {
		throw new Error(
			`ui/package.json has version ${ui} but Cargo.toml [workspace.package] has ${cargo}: they must match.`
		);
	}
	return checkVersion(cargo);
}

/**
 * Folder where `tauri build --target <target>` leaves the bundles, relative to the repo root.
 * @param {string} target
 * @returns {string}
 */
export function bundleDir(target) {
	return `target/${target}/release/bundle`;
}

/** Subfolders of the bundle folder that hold installers (the `.app` goes inside the `.dmg`). */
export const INSTALLER_DIRS = ['dmg', 'nsis'];

const ESCAPE = /[.*+?^${}()|[\]\\]/g;

/**
 * The published name of an installer that Tauri named `fileName`, or `null` if it is not an
 * installer of this version (an older build left in the same folder, a log...).
 *
 * `Barrendero_0.1.0_universal.dmg`   → `Barrendero_0.1.0_macos_universal.dmg`
 * `Barrendero_0.1.0_x64-setup.exe`   → `Barrendero_0.1.0_windows_x64-setup.exe`
 * @param {string} fileName
 * @param {string} version
 * @param {Os} os
 * @returns {string | null}
 */
export function publishedName(fileName, version, os) {
	const prefix = `${PRODUCT}_${version.replace(ESCAPE, '\\$&')}_`;
	const installer = new RegExp(`^${prefix}(universal|aarch64|x64|arm64)(?:\\.dmg|(-setup)\\.exe)$`);
	const match = fileName.match(installer);
	if (!match) return null;
	const [, arch, setup = ''] = match;
	const ext = fileName.slice(fileName.lastIndexOf('.'));
	return `${PRODUCT}_${version}_${os}_${arch}${setup}${ext}`;
}

/**
 * Name of the checksum file of `os`: one per OS, so the files of both machines can be put
 * together in the same folder.
 * @param {Os} os
 * @returns {string}
 */
export function checksumFileName(os) {
	return `SHA256SUMS-${os}.txt`;
}

/**
 * Text of the checksum file, in the format of `shasum -a 256` (checkable with `shasum -c`):
 * one `<hex>  <name>` line per file, sorted by name.
 * @param {{ name: string, sha256: string }[]} files
 * @returns {string}
 */
export function checksumText(files) {
	return [...files]
		.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
		.map((f) => `${f.sha256}  ${f.name}\n`)
		.join('');
}

/**
 * Whether `name` is a published file of `os` (an installer or its checksum file): the ones a
 * new run on that OS replaces in the output folder.
 * @param {string} name
 * @param {Os} os
 * @returns {boolean}
 */
export function belongsTo(name, os) {
	return name === checksumFileName(os) || name.includes(`_${os}_`);
}

/**
 * The license notices of third-party components (add-third-party-notices, D5): inside each
 * installer and published next to them, in the checksums of each OS. The same file on both
 * machines, so it does not belong to either (`belongsTo`) and a run on the other OS overwrites it
 * with the same bytes.
 */
export const NOTICES = 'THIRD-PARTY-NOTICES.md';

/**
 * Throws unless THIRD-PARTY-NOTICES.md exists: `tauri build` would fail on the missing resource,
 * and the release would have nothing to attach. Whether it is up to date is checked by
 * `pnpm audit:deps`, which needs the network.
 * @param {boolean} exists
 */
export function checkNotices(exists) {
	if (!exists) {
		throw new Error(`${NOTICES} is missing: run pnpm notices (and commit it) before building.`);
	}
}

/**
 * Arguments of `release.mjs`.
 * @param {string[]} argv
 * @returns {{ only?: string, allowDirty: boolean }}
 */
export function parseArgs(argv) {
	/** @type {{ only?: string, allowDirty: boolean }} */
	const args = { allowDirty: false };
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (arg === '--allow-dirty') args.allowDirty = true;
		else if (arg === '--only') {
			const value = argv[++i];
			if (!value || value.startsWith('--')) throw new Error('--only needs a Rust target.');
			args.only = value;
		} else if (arg.startsWith('--only=')) args.only = arg.slice('--only='.length);
		else throw new Error(`Unknown argument "${arg}" (valid: --only <target>, --allow-dirty).`);
	}
	return args;
}
