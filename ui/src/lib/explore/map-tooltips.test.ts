import { describe, expect, it } from 'vitest';
import { initialTooltips, saveTooltips, savedTooltips, TOOLTIPS_KEY } from './map-tooltips.ts';

function memory(initial: Record<string, string> = {}) {
	const data = new Map(Object.entries(initial));
	return {
		getItem: (k: string) => data.get(k) ?? null,
		setItem: (k: string, v: string) => void data.set(k, v),
		data
	};
}

describe('tooltip toggle preference', () => {
	it('round-trips the choice as on / off', () => {
		const storage = memory();
		saveTooltips(false, storage);
		expect(storage.data.get(TOOLTIPS_KEY)).toBe('off');
		expect(savedTooltips(storage)).toBe(false);
		saveTooltips(true, storage);
		expect(storage.data.get(TOOLTIPS_KEY)).toBe('on');
		expect(savedTooltips(storage)).toBe(true);
	});

	it('is on without a preference or with an unreadable one', () => {
		expect(savedTooltips(memory())).toBe(true);
		expect(savedTooltips(memory({ [TOOLTIPS_KEY]: 'maybe' }))).toBe(true);
		expect(savedTooltips(memory({ [TOOLTIPS_KEY]: '' }))).toBe(true);
		expect(savedTooltips(memory({ [TOOLTIPS_KEY]: 'false' }))).toBe(true);
	});

	it('does not fail without a storage or with one that throws', () => {
		expect(savedTooltips(null)).toBe(true);
		expect(() => saveTooltips(false, null)).not.toThrow();
		const broken = {
			getItem: () => {
				throw new Error('blocked');
			},
			setItem: () => {
				throw new Error('full');
			}
		};
		expect(savedTooltips(broken)).toBe(true);
		expect(() => saveTooltips(false, broken)).not.toThrow();
	});
});

describe('initialTooltips', () => {
	it('uses what is remembered', () => {
		expect(initialTooltips('', false, memory())).toBe(true);
		expect(initialTooltips('', false, memory({ [TOOLTIPS_KEY]: 'off' }))).toBe(false);
		expect(initialTooltips('', true, memory({ [TOOLTIPS_KEY]: 'off' }))).toBe(false);
	});

	it('with the simulated backend, ?tips= wins and nothing is saved', () => {
		const storage = memory({ [TOOLTIPS_KEY]: 'on' });
		expect(initialTooltips('?scan=instant&tips=off', true, storage)).toBe(false);
		expect(storage.data.get(TOOLTIPS_KEY)).toBe('on');
		expect(initialTooltips('?tips=on', true, memory({ [TOOLTIPS_KEY]: 'off' }))).toBe(true);
	});

	it('ignores ?tips= in the real app and an unknown value', () => {
		expect(initialTooltips('?tips=off', false, memory())).toBe(true);
		expect(initialTooltips('?tips=no', true, memory({ [TOOLTIPS_KEY]: 'off' }))).toBe(false);
	});
});
