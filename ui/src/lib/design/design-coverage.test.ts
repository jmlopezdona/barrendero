import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readTokensJson, resolveTokens } from '../../../scripts/build-tokens.js';
import { palettes, tokens, type Theme } from './tokens.ts';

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

/** Shadows of the canvas palettes, e.g. `"shadowFloat": "0 12px 32px rgba(0,0,0,.45)"`. */
const PALETTE_SHADOW = /"shadow\w+": "([^"]+)"/g;

/** A tree of tokens flattened to the names of the canvas variables (`bg.canvas` → `bg-canvas`). */
function flatten(node: object, prefix: string[] = [], out = new Map<string, string>()) {
	for (const [k, v] of Object.entries(node)) {
		const path = k === 'default' ? prefix : [...prefix, k];
		if (typeof v === 'object' && v !== null) flatten(v, path, out);
		else out.set(path.join('-'), String(v));
	}
	return out;
}

/**
 * Since add-light-theme the canvas sources take their colours from a palette by token name
 * (`var(--c-bg-canvas)` = `--bz-bg-canvas`): resolve them with the tokens of a theme.
 */
function resolveCanvasVars(text: string, theme: Theme): string {
	const byName = flatten(tokens.kind, ['kind']);
	flatten(tokens.usage, ['usage'], byName);
	flatten(palettes[theme], [], byName);
	return text.replace(/var\(--c-([\w-]+)\)/g, (all, name: string) => byName.get(name) ?? all);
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
		const withoutShadows = source
			.replace(/box-shadow:\s*[^;"]+/g, '')
			.replace(SHADOW_LITERAL, '')
			.replace(PALETTE_SHADOW, '');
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
		const shadows = new Set(
			Object.values(palettes).flatMap((p) =>
				Object.values(p.shadow).map((s) => s.replace(/\s+/g, ' '))
			)
		);
		const found = new Set<string>();
		for (const theme of Object.keys(palettes) as Theme[]) {
			const resolved = resolveCanvasVars(source, theme);
			for (const m of resolved.matchAll(/box-shadow:\s*([^;"]+)/g)) {
				const v = m[1].trim().replace(/\s+/g, ' ');
				if (!v.includes('{{') && v !== 'none') found.add(v);
			}
			for (const m of resolved.matchAll(SHADOW_LITERAL)) found.add(m[1].replace(/\s+/g, ' '));
		}
		for (const m of source.matchAll(PALETTE_SHADOW)) found.add(m[1].replace(/\s+/g, ' '));
		const missing = [...found].filter((s) => !shadows.has(s) && !(s in EXCLUDED)).sort();
		expect(missing, `canvas shadows without a token: ${missing.join(' | ')}`).toEqual([]);
	});
});
