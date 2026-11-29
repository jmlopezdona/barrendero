import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * No color is written by hand on the website (add-public-site, D2): every color comes from the
 * app's tokens (`var(--bz-*)`), or from color-mix() over them. Checked in the CSS files and in
 * the <style> blocks and style="" attributes of the Svelte components under src/.
 */
// fileURLToPath and not URL.pathname, which gives `/C:/…` on Windows.
const SRC = fileURLToPath(new URL('..', import.meta.url));
const COLOR =
	/#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/i;

function files(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (name === 'generated') return [];
		if (statSync(path).isDirectory()) return files(path);
		return /\.(css|svelte)$/.test(name) ? [path] : [];
	});
}

/** The CSS of a file: all of a .css, and only the styles of a .svelte. */
export function stylesOf(path: string, text: string): string {
	if (path.endsWith('.css')) return text;
	const blocks = [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
	const attrs = [...text.matchAll(/\sstyle="([^"]*)"/g)].map((m) => m[1]);
	return [...blocks, ...attrs].join('\n');
}

export function hardcodedColors(css: string): string[] {
	return css
		.split('\n')
		.map((line) => line.replace(/\/\*.*?\*\//g, ''))
		.filter((line) => COLOR.test(line))
		.map((line) => line.trim());
}

describe('no hardcoded colors on the website', () => {
	it('finds a hex color, rgb() and oklch()', () => {
		expect(hardcodedColors('a { color: #fff; }')).toHaveLength(1);
		expect(hardcodedColors('a { color: rgb(0 0 0); }')).toHaveLength(1);
		expect(hardcodedColors('a { color: oklch(70% 0.1 200); }')).toHaveLength(1);
		expect(hardcodedColors('a { color: var(--bz-accent); }')).toEqual([]);
		expect(
			hardcodedColors('a { color: color-mix(in oklab, var(--bz-accent) 20%, transparent); }')
		).toEqual([]);
	});

	it('looks only at the styles of a Svelte component', () => {
		const svelte =
			'<a href="#fade">x</a><div style="color: #abc"></div><style>p { color: #123456; }</style>';
		expect(hardcodedColors(stylesOf('x.svelte', svelte))).toHaveLength(2);
	});

	for (const path of files(SRC)) {
		it(`${relative(SRC, path)} uses only token colors`, () => {
			expect(hardcodedColors(stylesOf(path, readFileSync(path, 'utf8')))).toEqual([]);
		});
	}
});
