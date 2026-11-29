// @ts-check
// Pure logic of THIRD-PARTY-NOTICES.md (add-third-party-notices, D1 and D3): which npm package a
// bundled file belongs to, which file holds its license, and the Markdown of the whole notice.
// No side effects: generate.mjs runs cargo about and pnpm and writes the file; the Vite plugin of
// ui/vite.config.ts uses packageOf; notices.test.mjs tests this module.

/**
 * The npm package that a module id or file path of the bundle belongs to: the name after the last
 * `node_modules/` (`@scope/name` or `name`) and its folder. `null` for our own code.
 * @param {string} path
 * @returns {{ name: string, dir: string } | null}
 */
export function packageOf(path) {
	// Vite ids may start with \0 and end with a query (`?inline`, `?url`).
	const clean = path.replace(/^\0/, '').split('?')[0].replaceAll('\\', '/');
	const marker = '/node_modules/';
	const at = clean.lastIndexOf(marker);
	if (at === -1) {
		return null;
	}
	const base = at + marker.length;
	const segments = clean.slice(base).split('/');
	const parts = segments[0].startsWith('@') ? 2 : 1;
	if (segments.length <= parts || segments.slice(0, parts).some((s) => s === '')) {
		return null;
	}
	const name = segments.slice(0, parts).join('/');
	return { name, dir: clean.slice(0, base + name.length) };
}

/**
 * Kinds of license file, the most usual first: the word, then nothing, an extension or a separator
 * (`LICENSE`, `license.md`, `LICENCE-MIT`), so `licensee.js` is not one.
 */
const LICENSE_FILE = [/^licen[cs]e([.\-_].*)?$/i, /^copying([.\-_].*)?$/i, /^ofl([.\-_].*)?$/i];

/**
 * The license file among the names of the files of a package's folder (`LICENSE`, `license.md`,
 * `LICENCE-MIT`, `COPYING`, `OFL.txt`…), or `null` if there is none. Among several, the most
 * usual kind, then the shortest name, then the first by code point, so it never depends on the
 * order of the listing.
 * @param {string[]} names
 * @returns {string | null}
 */
export function pickLicenseFile(names) {
	/** @param {string} name */
	const kind = (name) => LICENSE_FILE.findIndex((re) => re.test(name));
	const candidates = names
		.filter((name) => kind(name) !== -1)
		.sort((a, b) => kind(a) - kind(b) || a.length - b.length || compare(a, b));
	return candidates[0] ?? null;
}

/**
 * @typedef {object} UiPackage
 * @property {string} name
 * @property {string} version
 * @property {string} license SPDX expression from package.json
 * @property {string} text the text of its license file, or the standard text of the license
 * @property {boolean} standard whether `text` is the standard text because the package has no file
 */

/**
 * The whole THIRD-PARTY-NOTICES.md: the header, the Rust section that cargo about writes with
 * about.hbs, and the UI section with each package in a stable order (name, then version).
 * @param {{ rust: string, ui: UiPackage[] }} input
 * @returns {string}
 */
export function composeNotices({ rust, ui }) {
	const packages = [...ui].sort((a, b) => compare(a.name, b.name) || compare(a.version, b.version));
	const lines = [
		'# Avisos de terceros',
		'',
		'Barrendero se distribuye con la licencia GPL-3.0-only (ver [LICENSE](LICENSE)). Contiene los',
		'componentes de terceros que siguen, cada uno con su licencia: los crates de Rust de la app',
		'en macOS y en Windows, y los paquetes npm que van dentro de la interfaz.',
		'',
		'Fichero generado con `pnpm notices`: no lo edites a mano.',
		'',
		normalize(rust),
		'',
		'## Interfaz',
		''
	];
	for (const pkg of packages) {
		const text = normalize(pkg.text);
		const fence = '`'.repeat(Math.max(4, longestRun(text, '`') + 1));
		lines.push(`### ${pkg.name} ${pkg.version}`, '', `Licencia: ${pkg.license}.`);
		if (pkg.standard) {
			lines.push(
				'',
				`El paquete no incluye fichero de licencia; este es el texto estándar de ${pkg.license}.`
			);
		}
		lines.push('', `${fence}text`, text, fence, '');
	}
	return `${lines.join('\n').trimEnd()}\n`;
}

/**
 * `text` with LF line ends, no trailing spaces and no blank lines at the start or the end, so the
 * file is the same on every system.
 * @param {string} text
 * @returns {string}
 */
export function normalize(text) {
	return text
		.replace(/\r\n?/g, '\n')
		.split('\n')
		.map((line) => line.trimEnd())
		.join('\n')
		.replace(/^\n+/, '')
		.trimEnd();
}

/**
 * @param {string} text
 * @param {string} char
 * @returns {number}
 */
function longestRun(text, char) {
	let longest = 0;
	for (const run of text.match(new RegExp(`\\${char}+`, 'g')) ?? []) {
		longest = Math.max(longest, run.length);
	}
	return longest;
}

/**
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
function compare(a, b) {
	return a < b ? -1 : a > b ? 1 : 0;
}
