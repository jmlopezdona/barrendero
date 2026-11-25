import { describe, expect, it } from 'vitest';
import Copy from '@lucide/svelte/icons/copy';
import { nextEnabled, placeMenu, type MenuItem } from './menu.ts';

const bounds = { width: 1000, height: 800 };
const size = { width: 290, height: 180 };

describe('placeMenu (add-folder-panel, D6)', () => {
	it('opens right and down from the point when it fits', () => {
		expect(placeMenu({ x: 100, y: 200 }, size, bounds)).toMatchObject({ x: 100, y: 200 });
	});

	it('is mirrored up and to the left near the bottom-right corner', () => {
		const place = placeMenu({ x: 970, y: 770 }, size, bounds);
		expect(place).toEqual({ x: 680, y: 590, side: { x: 'left', y: 'above' } });
	});

	it('always ends inside the bounds', () => {
		const place = placeMenu({ x: 100, y: 100 }, size, { width: 200, height: 150 });
		expect(place.x).toBeGreaterThanOrEqual(0);
		expect(place.y).toBeGreaterThanOrEqual(0);
	});
});

describe('nextEnabled', () => {
	const item = (id: string, disabled = false): MenuItem => ({
		id,
		label: id,
		icon: Copy,
		disabled
	});
	const items: MenuItem[] = [item('mark', true), item('show'), 'separator', item('copy')];

	it('skips disabled entries and separators, wrapping around', () => {
		expect(nextEnabled(items, -1, 1)).toBe(1);
		expect(nextEnabled(items, 1, 1)).toBe(3);
		expect(nextEnabled(items, 3, 1)).toBe(1);
		expect(nextEnabled(items, 1, -1)).toBe(3);
	});

	it('nothing enabled', () => {
		expect(nextEnabled([item('a', true), 'separator'], -1, 1)).toBeUndefined();
	});
});
