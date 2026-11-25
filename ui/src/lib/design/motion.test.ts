import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TOKENS_CSS } from '../../../scripts/build-tokens.js';
import { resizeDuration, tokens } from './tokens.ts';

function stubReducedMotion(reduce: boolean) {
	vi.stubGlobal('matchMedia', (query: string) => ({
		matches: reduce && query === '(prefers-reduced-motion: reduce)',
		media: query
	}));
}

describe('reduced motion', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('resizes in 450 ms with the standard easing by default', () => {
		stubReducedMotion(false);
		expect(resizeDuration()).toBe(450);
		expect(tokens.motion.resize.easing).toEqual([0.2, 0.8, 0.2, 1]);
	});

	it('resizes in 0 ms when the system asks to reduce motion', () => {
		stubReducedMotion(true);
		expect(resizeDuration()).toBe(0);
	});

	it('falls back to the full duration without matchMedia', () => {
		vi.stubGlobal('matchMedia', undefined);
		expect(resizeDuration()).toBe(450);
	});

	it('sets the CSS resize duration to 0ms under prefers-reduced-motion', () => {
		const css = readFileSync(TOKENS_CSS, 'utf8');
		expect(css).toContain('--bz-motion-resize-duration: 450ms;');
		expect(css).toContain('--bz-motion-resize-easing: cubic-bezier(0.2, 0.8, 0.2, 1);');
		expect(css).toMatch(
			/@media \(prefers-reduced-motion: reduce\) \{\s*:root \{\s*--bz-motion-resize-duration: 0ms;\s*\}\s*\}/
		);
	});
});
