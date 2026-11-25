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
