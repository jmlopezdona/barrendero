import { describe, expect, it } from 'vitest';
import { placeTooltip } from './tooltip.ts';

const bounds = { width: 1000, height: 400 };
const size = { width: 300, height: 60 };
const block = { left: 100, top: 50, right: 400, bottom: 126 };

describe('placeTooltip', () => {
	it('goes below the block, starting at the pointer', () => {
		expect(placeTooltip(block, 200, size, bounds, 5)).toEqual({
			x: 200,
			y: 131,
			side: { x: 'right', y: 'below' }
		});
	});

	it('is mirrored to the left of the pointer near the right edge', () => {
		const p = placeTooltip({ ...block, left: 950, right: 990 }, 980, size, bounds, 5);
		expect(p.side.x).toBe('left');
		expect(p.x).toBe(680);
		expect(p.x + size.width).toBeLessThanOrEqual(bounds.width);
	});

	it('goes above the block when there is no room below', () => {
		const low = { left: 100, top: 300, right: 400, bottom: 358 };
		const p = placeTooltip(low, 200, size, bounds, 5);
		expect(p.side.y).toBe('above');
		expect(p.y).toBe(235);
		expect(p.y + size.height).toBeLessThanOrEqual(low.top);
	});

	it('never covers the block under the pointer when it fits', () => {
		const p = placeTooltip(block, 200, size, bounds, 5);
		expect(p.y).toBeGreaterThanOrEqual(block.bottom);
	});

	it('stays inside bounds smaller than itself', () => {
		const p = placeTooltip(block, 50, size, { width: 200, height: 40 }, 5);
		expect(p.x).toBe(0);
		expect(p.y).toBe(0);
	});
});
