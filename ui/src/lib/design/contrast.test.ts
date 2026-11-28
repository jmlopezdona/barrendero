import { describe, expect, it } from 'vitest';
import { palettes, tokens, type Palette, type Theme } from './tokens.ts';

// RNF-7: every text/background pair of the design system reaches WCAG AA (4.5:1).
// Not listed on purpose: text.disabled and accent.disabled-text (disabled controls are exempt
// from WCAG 1.4.3) and success, which is only used for icons.

/** The pairs of a theme (add-light-theme: every pair must pass in both themes). */
function pairs(palette: Palette): [string, string, string][] {
	const { bg, text, accent, danger, badge } = palette;
	const usage = { ...tokens.usage, ...palette.usage };
	const { kind } = tokens;
	return [
		...Object.entries(bg)
			.filter(([name]) => name !== 'inverse')
			.flatMap(([name, value]): [string, string, string][] => [
				[`text.primary on bg.${name}`, text.primary, value],
				[`text.secondary on bg.${name}`, text.secondary, value],
				[`text.body on bg.${name}`, text.body, value]
			]),
		...Object.entries(kind).map(([name, value]): [string, string, string] => [
			`text.on-kind on kind.${name}`,
			text['on-kind'],
			value
		]),
		['text.on-kind on usage.marked', text['on-kind'], usage.marked],
		['text.inverse on accent', text.inverse, accent.default],
		['text.inverse on accent.hover', text.inverse, accent.hover],
		['text.inverse on danger', text.inverse, danger.default],
		['text.inverse on bg.inverse', text.inverse, bg.inverse],
		['text.inverse-muted on bg.inverse', text['inverse-muted'], bg.inverse],
		['accent on bg.canvas', accent.default, bg.canvas],
		['accent on bg.surface', accent.default, bg.surface],
		['accent on accent.surface', accent.default, accent.surface],
		['accent.text on accent.surface', accent.text, accent.surface],
		['accent.text-muted on accent.surface', accent['text-muted'], accent.surface],
		['accent.text-subtle on accent.surface', accent['text-subtle'], accent.surface],
		['accent.text on accent.chip', accent.text, accent.chip],
		['text.secondary on accent.surface', text.secondary, accent.surface],
		['danger on bg.surface', danger.default, bg.surface],
		['danger on bg.raised', danger.default, bg.raised],
		['danger.text on danger.surface', danger.text, danger.surface],
		['danger.text-muted on danger.surface', danger['text-muted'], danger.surface],
		['badge.safe.text on badge.safe.surface', badge.safe.text, badge.safe.surface],
		['badge.review.text on badge.review.surface', badge.review.text, badge.review.surface],
		['badge.neutral.text on badge.neutral.surface', badge.neutral.text, badge.neutral.surface],
		['usage.warning on bg.surface', usage.warning, bg.surface]
	];
}

function luminance(hex: string): number {
	const [r, g, b] = [1, 3, 5].map((i) => {
		const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
}

describe('text contrast', () => {
	it('computes the WCAG ratio', () => {
		expect(contrast('#FFFFFF', '#000000')).toBeCloseTo(21, 5);
		expect(contrast('#777777', '#777777')).toBe(1);
	});

	const all = (Object.keys(palettes) as Theme[]).flatMap((theme) =>
		pairs(palettes[theme]).map(([name, fg, b]): [string, string, string] => [
			`${theme}: ${name}`,
			fg,
			b
		])
	);
	it.each(all)('%s reaches 4.5:1', (_, fg, bgColor) => {
		expect(contrast(fg, bgColor)).toBeGreaterThanOrEqual(4.5);
	});
});
