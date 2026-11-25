import { describe, expect, it } from 'vitest';
import { formatBytes, formatPercent, formatShare } from './size.ts';

const GB = 1e9;
const nb = (s: string) => s.replace(/ /g, '\u00a0');

describe('formatBytes (spec «Formato de tamaños»)', () => {
	it.each([
		[44.5 * GB, '44,5 GB'],
		[476.3 * GB, '476 GB'],
		[1000.2 * GB, '1,0 TB'],
		[3998 * GB, '4,0 TB'],
		[782.3 * GB, '782 GB'],
		[994.7 * GB, '995 GB'],
		[12.1 * GB, '12,1 GB'],
		[2710 * GB, '2,7 TB'],
		[512e6, '512 MB'],
		[0, '0 B']
	])('%d bytes → %s in Spanish', (bytes, text) => {
		expect(formatBytes(bytes, 'es')).toBe(nb(text));
	});

	it('uses the English decimal separator', () => {
		expect(formatBytes(44.5 * GB, 'en')).toBe(nb('44.5 GB'));
	});

	it('moves to the next unit when rounding reaches 1000', () => {
		expect(formatBytes(999.96 * GB, 'es')).toBe(nb('1,0 TB'));
		expect(formatBytes(999.4 * GB, 'es')).toBe(nb('999 GB'));
	});

	it('never breaks between number and unit, and treats invalid sizes as 0', () => {
		expect(formatBytes(41.2 * GB, 'es')).toContain('\u00a0');
		expect(formatBytes(-5, 'es')).toBe(nb('0 B'));
		expect(formatBytes(Number.NaN, 'es')).toBe(nb('0 B'));
	});
});

describe('formatPercent', () => {
	it('rounds and adds the Spanish non-breaking space', () => {
		expect(formatPercent(782.3 / 994.7, 'es')).toBe(nb('79 %'));
		expect(formatPercent(431.8 / 476.3, 'es')).toBe(nb('91 %'));
	});

	it('has no space in English and is clamped to 0–100', () => {
		expect(formatPercent(0.79, 'en')).toBe('79%');
		expect(formatPercent(1.4, 'es')).toBe(nb('100 %'));
		expect(formatPercent(-1, 'es')).toBe(nb('0 %'));
	});
});

describe('formatShare', () => {
	it('shows one decimal in each language', () => {
		expect(formatShare(776 / 994.7, 'es')).toBe(nb('78,0 %'));
		expect(formatShare(776 / 994.7, 'en')).toBe('78.0%');
		expect(formatShare(12.1 / 994.7, 'es')).toBe(nb('1,2 %'));
		expect(formatShare(-1, 'es')).toBe(nb('0,0 %'));
		expect(formatShare(2, 'en')).toBe('100.0%');
	});
});
