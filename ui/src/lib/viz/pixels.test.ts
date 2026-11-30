import { describe, expect, it } from 'vitest';
import { canvasBox, lineWidth, snap, snapRect, trustsEngine } from './pixels.ts';

/** `v × dpr` is a whole number (with float noise). */
const whole = (v: number, dpr: number) => Math.abs(v * dpr - Math.round(v * dpr)) < 1e-6;

describe('canvasBox', () => {
	it('fits the bitmap to a fractional width at 2×', () => {
		const box = canvasBox({ left: 35, top: 317, width: 989.640625, height: 389 }, 2);
		expect(box).toMatchObject({ left: 0, top: 0, width: 989.640625, pixelWidth: 1980 });
		expect(box.cssWidth).toBe(990);
		expect(box.pixelHeight).toBe(778);
	});

	it('takes half pixels at 2× as whole physical pixels', () => {
		const box = canvasBox({ left: 35, top: 317, width: 1133.5, height: 518.5 }, 2);
		expect([box.pixelWidth, box.pixelHeight]).toEqual([2267, 1037]);
		expect([box.cssWidth, box.cssHeight]).toEqual([1133.5, 518.5]);
	});

	it('moves the canvas onto the physical grid at 1.5×', () => {
		const box = canvasBox({ left: 35, top: 317, width: 989.640625, height: 389 }, 1.5);
		expect(box.left).toBeCloseTo(1 / 3);
		expect(box.top).toBeCloseTo(1 / 3);
		expect(whole(35 + box.left, 1.5)).toBe(true);
		expect(whole(317 + box.top, 1.5)).toBe(true);
		expect(box.pixelWidth).toBe(1485);
		expect(box.cssWidth * 1.5).toBeCloseTo(box.pixelWidth);
		expect(box.cssWidth).toBeGreaterThanOrEqual(box.width);
	});

	it('leaves whole sizes alone', () => {
		const box = canvasBox({ left: 24, top: 100, width: 1013, height: 314 }, 2);
		expect(box).toMatchObject({ left: 0, top: 0, cssWidth: 1013, cssHeight: 314 });
		expect([box.pixelWidth, box.pixelHeight]).toEqual([2026, 628]);
	});

	it('ignores float noise and empty stages', () => {
		expect(canvasBox({ left: 0, top: 0, width: 100.0000001, height: 0 }, 2)).toMatchObject({
			pixelWidth: 200,
			pixelHeight: 0
		});
	});

	it('never sticks out by a whole physical pixel', () => {
		for (const dpr of [1, 1.25, 1.5, 2, 3])
			for (const width of [300.1, 517.33, 989.640625, 1000]) {
				const box = canvasBox({ left: 0, top: 0, width, height: 10 }, dpr);
				expect(box.cssWidth).toBeGreaterThanOrEqual(width - 1e-9);
				expect((box.cssWidth - width) * dpr).toBeLessThan(1);
			}
	});
});

describe('snap', () => {
	it('puts values on physical pixels', () => {
		expect(snap(412.37, 2)).toBe(412.5);
		expect(snap(412.37, 1)).toBe(412);
		expect(whole(snap(301.8, 1.5), 1.5)).toBe(true);
	});

	it('snaps both ends of a rectangle, so even gaps stay even', () => {
		const dpr = 1.5;
		// Siblings 3 px apart starting at fractional places.
		const xs = [0, 101.37, 202.74, 304.11];
		const rects = xs.map((x) => snapRect(x, 0.4, 98.37, 20.2, dpr));
		for (const r of rects) {
			expect(whole(r.x, dpr) && whole(r.x + r.w, dpr) && whole(r.y, dpr)).toBe(true);
		}
		const gaps = rects.slice(1).map((r, i) => r.x - (rects[i].x + rects[i].w));
		expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThanOrEqual(1 / dpr + 1e-9);
	});
});

describe('lineWidth', () => {
	it('is a whole number of physical pixels, at least one', () => {
		expect(lineWidth(1, 2)).toBe(1);
		expect(lineWidth(1, 1.5) * 1.5).toBe(2);
		expect(lineWidth(2, 1.5) * 1.5).toBe(3);
		expect(lineWidth(0.25, 1)).toBe(1);
	});
});

describe('canvasBox with the engine’s pixels (Chromium)', () => {
	it('fills the stage without moving the canvas, with the bitmap the engine says', () => {
		// WebView2 with Windows' text size at 105 %: a ratio of 2.1.
		const rect = { left: 34.99256, top: 316.86758, width: 755.14142, height: 314.02533 };
		const engine = { cssWidth: 1586 / 2.1, cssHeight: 659 / 2.1, width: 1586, height: 659 };
		const box = canvasBox(rect, 2.1, engine);
		expect(box).toMatchObject({ left: 0, top: 0, width: rect.width, height: rect.height });
		// A whole number of physical pixels: 1586 / 2.1, not the stage's 1585.8.
		expect(box.cssWidth * 2.1).toBeCloseTo(1586, 9);
		expect([box.pixelWidth, box.pixelHeight]).toEqual([1586, 659]);
	});

	it('uses a rounded size until the engine measures the canvas at the stage’s size', () => {
		const rect = { left: 0, top: 0, width: 800.3, height: 300 };
		const before = { cssWidth: 801, cssHeight: 300, width: 1682, height: 630 };
		const box = canvasBox(rect, 2.1, before);
		expect([box.pixelWidth, box.pixelHeight]).toEqual([Math.round(800.3 * 2.1), 630]);
	});

	it('does not trust an emulated ratio, which reports CSS pixels', () => {
		// Playwright's deviceScaleFactor 1.5: the engine says 990 for a 990 px canvas.
		const engine = { cssWidth: 990, cssHeight: 419, width: 990, height: 419 };
		expect(trustsEngine(engine, 1.5)).toBe(false);
		const box = canvasBox({ left: 35, top: 317, width: 989.64, height: 419 }, 1.5, engine);
		expect(box.left).toBeCloseTo(1 / 3);
		expect(box.pixelWidth).toBe(1485);
		expect(trustsEngine({ cssWidth: 755.238, cssHeight: 314, width: 1586, height: 660 }, 2.1)).toBe(
			true
		);
	});
});
