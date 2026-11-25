import { describe, expect, it } from 'vitest';
import { fitCount } from './cart-bar.ts';

describe('chips that fit on one line (add-deletion-cart)', () => {
	it('keeps every chip when they all fit', () => {
		expect(fitCount([100, 100, 100], 6, 312, 40)).toBe(3);
		expect(fitCount([], 6, 100, 40)).toBe(0);
	});

	it('keeps room for «+N» when they do not', () => {
		// 100 + 6 + 100 = 206; with «+N» (40) and its gap: 252 ≤ 260.
		expect(fitCount([100, 100, 100], 6, 260, 40)).toBe(2);
		expect(fitCount([100, 100, 100], 6, 250, 40)).toBe(1);
	});

	it('can show only «+N»', () => {
		expect(fitCount([300, 100], 6, 200, 40)).toBe(0);
	});

	it('fits fewer chips as the width shrinks', () => {
		const widths = Array.from({ length: 17 }, () => 120);
		const counts = [1400, 1000, 600, 300].map((w) => fitCount(widths, 6, w, 48));
		expect(counts).toEqual([...counts].sort((a, b) => b - a));
		expect(counts.at(-1)).toBeLessThan(counts[0]);
	});
});
