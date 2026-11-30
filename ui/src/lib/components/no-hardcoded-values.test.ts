import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// add-base-components (D7): components take every colour, length and duration from the tokens
// (`var(--bz-*)`). This test reads the <style> block and the `style` attributes of each component
// and fails naming the file and the value when it finds a literal colour, px length or duration.

const DIR = dirname(fileURLToPath(import.meta.url));

/** Literal values that are allowed on purpose, with the reason. Keep it short. */
const ALLOWED: { file: string; value: string; reason: string }[] = [];

const PATTERNS: [string, RegExp][] = [
	['hex colour', /#[0-9a-fA-F]{3,8}\b/g],
	['rgb() colour', /\brgba?\([^)]*\)/g],
	['hsl() colour', /\bhsla?\([^)]*\)/g],
	['px length', /(?<![\w-])(?!0px\b)\d*\.?\d+px\b/g],
	['duration', /(?<![\w-])\d*\.?\d+m?s\b/g]
];

/** Style sources of a component: the <style> block and every inline style attribute/directive. */
export function styleSources(source: string): string[] {
	const withoutComments = source.replace(/<!--[\s\S]*?-->/g, '');
	const blocks = [...withoutComments.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) =>
		m[1].replace(/\/\*[\s\S]*?\*\//g, '')
	);
	const markup = withoutComments
		.replace(/<script[\s\S]*?<\/script>/g, '')
		.replace(/<style[\s\S]*?<\/style>/g, '');
	const inline = [
		...markup.matchAll(/\bstyle(?::[\w-]+)?=(?:"([^"]*)"|'([^']*)'|\{([^}]*)\})/g)
	].map((m) => m[1] ?? m[2] ?? m[3]);
	return [...blocks, ...inline];
}

export function findHardcoded(source: string): string[] {
	return styleSources(source).flatMap((css) =>
		PATTERNS.flatMap(([kind, re]) => [...css.matchAll(re)].map((m) => `${kind} ${m[0]}`))
	);
}

const components = readdirSync(DIR).filter((f) => f.endsWith('.svelte'));

/** Every token declared in tokens.css (both themes declare the same names). */
const TOKENS = new Set(
	[...readFileSync(join(DIR, '../design/tokens.css'), 'utf8').matchAll(/(--bz-[\w-]+)\s*:/g)].map(
		(m) => m[1]
	)
);

describe('components use tokens only', () => {
	it('finds the components', () => {
		expect(components.length).toBeGreaterThan(0);
	});

	it('detects literal values', () => {
		const sample = `<div style="color: #fff"></div><style>
			a { width: 13px; margin: 0px; transition: color 150ms; background: rgba(0,0,0,.5); }
			/* #123456 in a comment is ignored */
			b { padding: var(--bz-space-4); }
		</style>`;
		expect(findHardcoded(sample).sort()).toEqual([
			'duration 150ms',
			'hex colour #fff',
			'px length 13px',
			'rgb() colour rgba(0,0,0,.5)'
		]);
	});

	// add-tooltip-toggle (D6): a misspelt token makes the browser drop the whole declaration (the
	// ViewToggle had no border for that reason).
	it.each(components)('%s only uses tokens that exist', (file) => {
		const source = readFileSync(join(DIR, file), 'utf8');
		const own = new Set([...source.matchAll(/(--bz-[\w-]+)\s*:/g)].map((m) => m[1]));
		const missing = [...source.matchAll(/var\((--bz-[\w-]+)/g)]
			.map((m) => m[1])
			.filter((name) => !TOKENS.has(name) && !own.has(name));
		expect(missing, `${file}: unknown tokens`).toEqual([]);
	});

	it.each(components)('%s has no hard-coded colours, lengths or durations', (file) => {
		const source = readFileSync(join(DIR, file), 'utf8');
		const found = findHardcoded(source).filter(
			(f) => !ALLOWED.some((a) => a.file === file && f.endsWith(` ${a.value}`))
		);
		expect(found, `${file}: use a --bz-* token instead of ${found.join(', ')}`).toEqual([]);
	});
});
