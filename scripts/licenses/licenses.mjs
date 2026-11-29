// @ts-check
// Pure logic of the npm license check (prepare-public-release, D3): which licenses are allowed
// and which packages of the UI break the rule. No side effects: check.mjs runs pnpm and reads
// deny.toml; check.test.mjs tests this module.
//
// Barrendero is GPL-3.0-only. The UI is compiled into the app, so its packages must have a
// license compatible with that. Every package of the UI is checked, not only `dependencies`:
// the runtime of Svelte and SvelteKit is a devDependency that still ends up in the bundle.

/**
 * Licenses allowed only for some packages, with the reason.
 * @type {{ license: string, packages: RegExp, reason: string }[]}
 */
export const EXTRA = [
	{
		license: 'OFL-1.1',
		packages: /^@fontsource(-variable)?\//,
		reason:
			'fonts shipped as separate files next to the code; the OFL allows bundling them with any software'
	},
	{
		license: 'BlueOak-1.0.0',
		packages: /^(minimatch|@isaacs\/[^/]+)$/,
		reason: 'permissive license of build-time tools; nothing of them reaches the app'
	}
];

/**
 * The `allow` list of the `[licenses]` table of deny.toml.
 * @param {string} toml
 * @returns {string[]}
 */
export function parseAllowList(toml) {
	const table = toml.split(/^\[licenses\]\s*$/m)[1]?.split(/^\[/m)[0] ?? '';
	const list = table.match(/^allow\s*=\s*\[([\s\S]*?)\]/m)?.[1];
	if (list === undefined) {
		throw new Error('deny.toml has no allow list in [licenses]');
	}
	return [...list.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
}

/**
 * Whether an SPDX expression is satisfied by the allowed licenses: one alternative of an `OR`,
 * every part of an `AND`. `A WITH exception` is one license.
 * @param {string} expression
 * @param {(license: string) => boolean} allowed
 * @returns {boolean}
 */
export function satisfies(expression, allowed) {
	const text = unwrap(expression.trim());
	if (text === '') {
		return false;
	}
	const alternatives = splitTop(text, 'OR');
	if (alternatives.length > 1) {
		return alternatives.some((part) => satisfies(part, allowed));
	}
	const parts = splitTop(text, 'AND');
	if (parts.length > 1) {
		return parts.every((part) => satisfies(part, allowed));
	}
	return allowed(text);
}

/**
 * `text` without one pair of parentheses around all of it (`(A OR B)`, not `(A) AND (B)`).
 * @param {string} text
 * @returns {string}
 */
function unwrap(text) {
	if (!text.startsWith('(') || !text.endsWith(')')) {
		return text;
	}
	let depth = 0;
	for (let i = 0; i < text.length - 1; i++) {
		if (text[i] === '(') depth++;
		else if (text[i] === ')') depth--;
		if (depth === 0) {
			return text;
		}
	}
	return text.slice(1, -1).trim();
}

/**
 * Splits `text` on ` OP ` outside parentheses.
 * @param {string} text
 * @param {'OR' | 'AND'} op
 * @returns {string[]}
 */
function splitTop(text, op) {
	const parts = [];
	let depth = 0;
	let start = 0;
	const token = ` ${op} `;
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (c === '(') depth++;
		else if (c === ')') depth--;
		else if (depth === 0 && text.startsWith(token, i)) {
			parts.push(text.slice(start, i));
			start = i + token.length;
			i += token.length - 1;
		}
	}
	parts.push(text.slice(start));
	return parts;
}

/**
 * @typedef {object} Violation
 * @property {string} name
 * @property {string} version
 * @property {string} license
 */

/**
 * The packages of `pnpm licenses list --json` whose license is not allowed.
 * @param {Record<string, { name: string, versions: string[] }[]>} listing
 * @param {string[]} allow
 * @returns {Violation[]}
 */
export function violations(listing, allow) {
	const allowSet = new Set(allow);
	/** @type {Violation[]} */
	const out = [];
	for (const [license, packages] of Object.entries(listing)) {
		for (const pkg of packages) {
			const allowed = (/** @type {string} */ id) =>
				allowSet.has(id) || EXTRA.some((e) => e.license === id && e.packages.test(pkg.name));
			if (!satisfies(license, allowed)) {
				out.push({ name: pkg.name, version: pkg.versions.join(', '), license });
			}
		}
	}
	return out.sort((a, b) => a.name.localeCompare(b.name));
}
