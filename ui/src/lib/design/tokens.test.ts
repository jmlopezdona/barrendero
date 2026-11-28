import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	TOKENS_CSS,
	TOKENS_TS,
	generate,
	readTokensJson,
	resolveTokens
} from '../../../scripts/build-tokens.js';

const REGENERATE =
	'Generated design tokens are out of date: run `pnpm tokens` and commit the result';

describe('generated token files', () => {
	const { css, ts } = generate(readTokensJson());

	it('tokens.css matches tokens.json', () => {
		expect(readFileSync(TOKENS_CSS, 'utf8') === css, REGENERATE).toBe(true);
	});

	it('tokens.ts matches tokens.json', () => {
		expect(readFileSync(TOKENS_TS, 'utf8') === ts, REGENERATE).toBe(true);
	});

	it('exposes semantic and domain tokens but no primitives', () => {
		const json = readTokensJson();
		expect(css).toContain('--bz-bg-canvas:');
		expect(css).toContain('--bz-kind-dev:');
		expect(css).toContain('--bz-usage-trash:');
		for (const group of Object.keys(json.primitive).filter((k) => !k.startsWith('$'))) {
			expect(css, `primitive group "${group}" leaked into tokens.css`).not.toMatch(
				new RegExp(`--bz-(primitive-)?${group}-`)
			);
		}
		expect(ts).not.toContain('"primitive"');
	});

	it('resolves every alias to a concrete value', () => {
		for (const t of resolveTokens(readTokensJson())) {
			expect(JSON.stringify(t.value), t.path.join('.')).not.toMatch(/"\{[\w.-]+\}"/);
		}
	});
});

describe('themes (add-light-theme)', () => {
	const json = readTokensJson();

	/** Paths of the tokens under a node, without the `$` keys. */
	type Node = { [key: string]: Node | unknown };
	function keys(node: Node, prefix = ''): string[] {
		if ('$value' in node) return [prefix];
		return Object.entries(node)
			.filter(([k]) => !k.startsWith('$'))
			.flatMap(([k, v]) => keys(v as Node, prefix ? `${prefix}.${k}` : k));
	}

	it('defines exactly the same keys in the light and the dark theme', () => {
		const dark = new Set(keys(json.theme.dark));
		const light = new Set(keys(json.theme.light));
		const onlyDark = [...dark].filter((k) => !light.has(k));
		const onlyLight = [...light].filter((k) => !dark.has(k));
		expect(onlyDark, `missing in theme.light: ${onlyDark.join(', ')}`).toEqual([]);
		expect(onlyLight, `missing in theme.dark: ${onlyLight.join(', ')}`).toEqual([]);
	});

	it('names the key that a theme lacks', () => {
		const broken = structuredClone(json);
		delete broken.theme.light.bg.canvas;
		expect(() => generate(broken)).toThrow(/theme\.dark\.bg\.canvas has no light counterpart/);
	});

	it('writes the light theme for the system and for data-theme="light", one variable each', () => {
		const { css } = generate(json);
		expect(css).toContain('@media (prefers-color-scheme: light)');
		expect(css).toContain(":root:not([data-theme='dark'])");
		expect(css).toContain(":root[data-theme='light']");
		expect(css.match(/--bz-bg-canvas:/g)).toHaveLength(3);
		expect(css).toContain('color-scheme: light;');
	});
});

describe('alias resolution', () => {
	it('rejects broken aliases', () => {
		const json = { a: { $type: 'color', b: { $value: '{a.missing}' } } };
		expect(() => resolveTokens(json)).toThrow(/Broken alias \{a\.missing\}/);
	});

	it('rejects circular aliases', () => {
		const json = {
			a: { $type: 'color', x: { $value: '{a.y}' }, y: { $value: '{a.x}' } }
		};
		expect(() => resolveTokens(json)).toThrow(/Circular alias/);
	});
});
