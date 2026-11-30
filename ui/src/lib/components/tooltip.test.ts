import { describe, expect, it } from 'vitest';
import { placeTooltip } from './tooltip.ts';

const bounds = { width: 1000, height: 400 };
const size = { width: 300, height: 60 };
const block = { left: 100, top: 50, right: 400, bottom: 126 };

describe('placeTooltip', () => {
	it('goes below the block, starting at the pointer', () => {
		expect(placeTooltip(block, { x: 200, y: 80 }, size, bounds, 5)).toEqual({
			x: 200,
			y: 131,
			side: { x: 'right', y: 'below' }
		});
	});

	it('is mirrored to the left of the pointer near the right edge', () => {
		const p = placeTooltip({ ...block, left: 950, right: 990 }, { x: 980, y: 80 }, size, bounds, 5);
		expect(p.side.x).toBe('left');
		expect(p.x).toBe(680);
		expect(p.x + size.width).toBeLessThanOrEqual(bounds.width);
	});

	it('goes above the block when there is no room below', () => {
		const low = { left: 100, top: 300, right: 400, bottom: 358 };
		const p = placeTooltip(low, { x: 200, y: 320 }, size, bounds, 5);
		expect(p.side.y).toBe('above');
		expect(p.y).toBe(235);
		expect(p.y + size.height).toBeLessThanOrEqual(low.top);
	});

	it('never covers the block under the pointer when it fits', () => {
		const p = placeTooltip(block, { x: 200, y: 80 }, size, bounds, 5);
		expect(p.y).toBeGreaterThanOrEqual(block.bottom);
	});

	it('stays inside bounds smaller than itself', () => {
		const p = placeTooltip(block, { x: 50, y: 80 }, size, { width: 200, height: 40 }, 5);
		expect(p.x).toBe(0);
		expect(p.y).toBe(0);
	});

	describe('a block as tall as the bounds (fix-tooltip-tall-blocks)', () => {
		const tall = { left: 100, top: 10, right: 400, bottom: 395 };

		it('goes just below the pointer when the pointer is high', () => {
			const p = placeTooltip(tall, { x: 200, y: 30 }, size, bounds, 5);
			expect(p).toEqual({ x: 200, y: 35, side: { x: 'right', y: 'below' } });
		});

		it('goes just above the pointer when there is no room below it', () => {
			const p = placeTooltip(tall, { x: 200, y: 380 }, size, bounds, 5);
			expect(p.side.y).toBe('above');
			expect(p.y + size.height).toBe(375);
		});

		it('never covers the pointer and stays inside the bounds', () => {
			for (const y of [10, 30, 100, 200, 300, 345, 346, 390]) {
				const p = placeTooltip(tall, { x: 200, y }, size, bounds, 5);
				expect(p.y > y || p.y + size.height < y).toBe(true);
				expect(p.y).toBeGreaterThanOrEqual(0);
				expect(p.y + size.height).toBeLessThanOrEqual(bounds.height);
			}
		});
	});

	it('ignores where the pointer is in a block with room below', () => {
		for (const y of [50, 90, 126]) {
			expect(placeTooltip(block, { x: 200, y }, size, bounds, 5)).toEqual({
				x: 200,
				y: 131,
				side: { x: 'right', y: 'below' }
			});
		}
	});
});
