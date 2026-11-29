import { describe, expect, it } from 'vitest';
import { initialMapView, MAP_VIEW_KEY, saveMapView, savedMapView } from './map-view.ts';

function memory(initial: Record<string, string> = {}) {
	const data = new Map(Object.entries(initial));
	return {
		getItem: (k: string) => data.get(k) ?? null,
		setItem: (k: string, v: string) => void data.set(k, v),
		data
	};
}

describe('map view preference', () => {
	it('round-trips the chosen view', () => {
		const storage = memory();
		saveMapView('treemap', storage);
		expect(storage.data.get(MAP_VIEW_KEY)).toBe('treemap');
		expect(savedMapView(storage)).toBe('treemap');
		saveMapView('icicle', storage);
		expect(savedMapView(storage)).toBe('icicle');
	});

	it('opens with the treemap without a preference or with an unreadable one', () => {
		expect(savedMapView(memory())).toBe('treemap');
		expect(savedMapView(memory({ [MAP_VIEW_KEY]: 'sunburst' }))).toBe('treemap');
		expect(savedMapView(memory({ [MAP_VIEW_KEY]: '' }))).toBe('treemap');
	});

	it('keeps the icicle of someone who chose it', () => {
		expect(savedMapView(memory({ [MAP_VIEW_KEY]: 'icicle' }))).toBe('icicle');
	});

	it('does not fail without a storage or with one that throws', () => {
		expect(savedMapView(null)).toBe('treemap');
		expect(() => saveMapView('treemap', null)).not.toThrow();
		const broken = {
			getItem: () => {
				throw new Error('blocked');
			},
			setItem: () => {
				throw new Error('full');
			}
		};
		expect(savedMapView(broken)).toBe('treemap');
		expect(() => saveMapView('treemap', broken)).not.toThrow();
	});
});

describe('initialMapView', () => {
	const saved = memory({ [MAP_VIEW_KEY]: 'treemap' });

	it('uses what is remembered', () => {
		expect(initialMapView('', true, saved)).toBe('treemap');
		expect(initialMapView('', false, memory())).toBe('treemap');
		expect(initialMapView('', false, memory({ [MAP_VIEW_KEY]: 'icicle' }))).toBe('icicle');
	});

	it('with the simulated backend, ?viz= wins and nothing is saved', () => {
		const storage = memory({ [MAP_VIEW_KEY]: 'treemap' });
		expect(initialMapView('?scan=instant&viz=icicle', true, storage)).toBe('icicle');
		expect(initialMapView('?viz=treemap', true, memory())).toBe('treemap');
		expect(storage.data.get(MAP_VIEW_KEY)).toBe('treemap');
	});

	it('ignores ?viz= in the real app and an unknown value', () => {
		expect(initialMapView('?viz=icicle', false, memory())).toBe('treemap');
		expect(initialMapView('?viz=pie', true, saved)).toBe('treemap');
	});
});
