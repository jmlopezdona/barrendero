import { describe, expect, it } from 'vitest';
import {
	autoWidth,
	fitsSideBySide,
	forgetShare,
	layout,
	PANEL_LIMITS,
	saveShare,
	savedShare,
	shareOf,
	SHARE_KEY,
	step
} from './panel-width.ts';

/** A `Storage` stand-in backed by a map. */
function memory(initial: Record<string, string> = {}) {
	const map = new Map(Object.entries(initial));
	return {
		map,
		getItem: (k: string) => map.get(k) ?? null,
		setItem: (k: string, v: string) => void map.set(k, v),
		removeItem: (k: string) => void map.delete(k)
	};
}

describe('limits', () => {
	it('come from the tokens', () => {
		expect(PANEL_LIMITS).toEqual({
			panelMin: 360,
			panelMax: 720,
			mapMin: 640,
			gap: 20,
			share: 0.25
		});
	});
});

describe('layout without a saved share', () => {
	it('puts the panel below the icicle at the narrowest window (960 px, 896 px of body)', () => {
		expect(layout(896, null).mode).toBe('column');
		expect(fitsSideBySide(896)).toBe(false);
	});

	it('goes side by side exactly when both minimums and the gap fit', () => {
		expect(layout(1019, null).mode).toBe('column');
		expect(layout(1020, null)).toEqual({ mode: 'row', panel: 360, min: 360, max: 360 });
	});

	it('keeps 360 px at 1440 px of window (1376 px of body), like the captures', () => {
		expect(layout(1376, null)).toEqual({ mode: 'row', panel: 360, min: 360, max: 716 });
	});

	it('gives the panel 25 % on a big monitor (2560 px of window)', () => {
		expect(layout(2496, null).panel).toBe(624);
		expect(autoWidth(2496)).toBe(624);
	});

	it('stops the automatic width at 720 px', () => {
		expect(layout(3000, null).panel).toBe(720);
		expect(layout(3000, null).max).toBe(2340);
	});
});

describe('layout with a saved share', () => {
	it('uses the share when it fits', () => {
		expect(layout(2496, 0.4).panel).toBe(998);
		expect(layout(1376, 0.4).panel).toBe(550);
	});

	it('clamps a share that leaves the icicle under its minimum, without changing it', () => {
		expect(layout(1376, 0.7).panel).toBe(716);
	});

	it('clamps a share under the panel minimum', () => {
		expect(layout(1376, 0.1).panel).toBe(360);
	});

	it('never has a maximum under the minimum', () => {
		const narrow = layout(800, 0.5);
		expect(narrow.mode).toBe('column');
		expect(narrow.max).toBe(360);
		expect(narrow.panel).toBe(360);
	});
});

describe('step', () => {
	const at = layout(1376, null);

	it('moves the panel by the delta', () => {
		expect(step(at, 48)).toBe(408);
		expect(step({ ...at, panel: 400 }, -16)).toBe(384);
	});

	it('stops at both ends', () => {
		expect(step({ ...at, panel: 400 }, -64)).toBe(360);
		expect(step({ ...at, panel: 700 }, 64)).toBe(716);
	});
});

describe('shareOf', () => {
	it('is the panel over the body', () => {
		expect(shareOf(560, 1400)).toBe(0.4);
		expect(shareOf(560, 0)).toBeNull();
	});
});

describe('remembered share', () => {
	it('goes there and back', () => {
		const storage = memory();
		saveShare(0.4, storage);
		expect(storage.map.get(SHARE_KEY)).toBe('0.4');
		expect(savedShare(storage)).toBe(0.4);
	});

	it('ignores what does not make sense', () => {
		for (const raw of ['', 'abc', '0', '1', '-0.2', '1.5', 'NaN', 'Infinity']) {
			expect(savedShare(memory({ [SHARE_KEY]: raw }))).toBeNull();
		}
		expect(savedShare(memory())).toBeNull();
	});

	it('does not save a share out of range', () => {
		const storage = memory();
		saveShare(0, storage);
		saveShare(1, storage);
		saveShare(Number.NaN, storage);
		expect(storage.map.size).toBe(0);
	});

	it('is forgotten when going back to the automatic width', () => {
		const storage = memory({ [SHARE_KEY]: '0.4' });
		forgetShare(storage);
		expect(savedShare(storage)).toBeNull();
	});

	it('does not fail without a storage or with one that throws', () => {
		expect(savedShare(null)).toBeNull();
		expect(() => saveShare(0.4, null)).not.toThrow();
		expect(() => forgetShare(null)).not.toThrow();
		const broken = {
			getItem: () => null,
			setItem: () => {
				throw new Error('QuotaExceededError');
			},
			removeItem: () => {
				throw new Error('SecurityError');
			}
		};
		expect(() => saveShare(0.4, broken)).not.toThrow();
		expect(() => forgetShare(broken)).not.toThrow();
	});
});
