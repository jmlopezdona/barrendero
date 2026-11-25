import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readTokensJson, resolveTokens } from '../../../scripts/build-tokens.js';
import { tokens } from './tokens.ts';

// Every colour and shadow of the validated hi-fi design must have a token (design D3).
const SOURCES = resolve(import.meta.dirname, '../../../../docs/design-hifi/sources');

/** Shadows built in scripts, e.g. `ring: selected ? 'inset 0 0 0 3px #FFFFFF' : …`. */
const SHADOW_LITERAL = /'((?:inset )?0 [^']*(?:rgba\([^)]*\)|#[0-9A-Fa-f]{6}))'/g;

/** Values in the canvas that are not UI colours, with the reason. Keep it empty if possible. */
const EXCLUDED: Record<string, string> = {
	// Written as text in the shadow.float label of the design system page, not used as a colour.
	'RGBA(0,0,0,.45)': 'label text of shadow.float (covered by the shadow test)'
};

function normalizeColor(value: string): string {
	const v = value.replace(/\s+/g, '').toUpperCase();
	if (/^#[0-9A-F]{3}$/.test(v)) return '#' + [...v.slice(1)].map((c) => c + c).join('');
	return v;
}

function canvasSources(): string {
	return readdirSync(SOURCES)
		.filter((f) => f.endsWith('.dc.html'))
		.map((f) => readFileSync(resolve(SOURCES, f), 'utf8'))
		.join('\n')
		.replace(/<!--[\s\S]*?-->/g, '')
		.replace(/<link[^>]*>/g, '');
}

function tokenValues(type: string): Set<string> {
	const values = resolveTokens(readTokensJson())
		.filter((t) => t.name.length > 0 && t.type === type)
		.map((t) => t.value);
	return new Set(values.map((v) => (type === 'color' ? normalizeColor(String(v)) : '')));
}

describe('design coverage', () => {
	const source = canvasSources();

	it('finds the canvas sources', () => {
		expect(source.length).toBeGreaterThan(10_000);
	});

	it('has a token for every colour of the canvas', () => {
		const colors = tokenValues('color');
		// Colours inside shadows are covered by the shadow tokens (next test).
		const withoutShadows = source.replace(/box-shadow:\s*[^;"]+/g, '').replace(SHADOW_LITERAL, '');
		const found = new Set(
			[
				...withoutShadows.matchAll(
					/#(?:[0-9A-Fa-f]{8}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{3,4})\b|rgba?\([^)]*\)/g
				)
			].map((m) => normalizeColor(m[0]))
		);
		const missing = [...found].filter((c) => !colors.has(c) && !(c in EXCLUDED)).sort();
		expect(missing, `canvas colours without a token: ${missing.join(', ')}`).toEqual([]);
	});

	it('has a token for every box-shadow of the canvas', () => {
		const shadows = new Set(Object.values(tokens.shadow).map((s) => s.replace(/\s+/g, ' ')));
		const found = new Set(
			[...source.matchAll(/box-shadow:\s*([^;"]+)/g)]
				.map((m) => m[1].trim().replace(/\s+/g, ' '))
				.filter((v) => !v.includes('{{') && v !== 'none')
		);
		for (const m of source.matchAll(SHADOW_LITERAL)) {
			found.add(m[1].replace(/\s+/g, ' '));
		}
		const missing = [...found].filter((s) => !shadows.has(s) && !(s in EXCLUDED)).sort();
		expect(missing, `canvas shadows without a token: ${missing.join(' | ')}`).toEqual([]);
	});
});
