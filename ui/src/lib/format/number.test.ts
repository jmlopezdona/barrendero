import { describe, expect, it } from 'vitest';
import { formatCompactCount, formatCount, formatElapsed, formatRate } from './number.ts';
import { formatBytes } from './size.ts';

const NBSP = ' ';

describe('formatCount', () => {
	it('groups thousands with a dot in Spanish', () => {
		expect(formatCount(1_284_311, 'es')).toBe('1.284.311');
		expect(formatCount(212_904, 'es')).toBe('212.904');
		expect(formatCount(1234, 'es')).toBe('1.234');
		expect(formatCount(999, 'es')).toBe('999');
		expect(formatCount(0, 'es')).toBe('0');
	});

	it('groups with a comma in English and treats invalid counts as 0', () => {
		expect(formatCount(1_284_311, 'en')).toBe('1,284,311');
		expect(formatCount(-5, 'es')).toBe('0');
		expect(formatCount(Number.NaN, 'es')).toBe('0');
	});
});

describe('formatRate', () => {
	it('shows thousands and millions of files per second', () => {
		expect(formatRate(61_000, 'es')).toBe(`61${NBSP}k/s`);
		expect(formatRate(850, 'es')).toBe('850/s');
		expect(formatRate(0, 'es')).toBe('0/s');
		expect(formatRate(1_234_000, 'es')).toBe(`1,2${NBSP}M/s`);
		expect(formatRate(1_234_000, 'en')).toBe(`1.2${NBSP}M/s`);
		expect(formatRate(999_700, 'es')).toBe(`1,0${NBSP}M/s`);
	});
});

describe('formatElapsed', () => {
	it('uses mm:ss, and h:mm:ss from one hour on', () => {
		expect(formatElapsed(21_000)).toBe('00:21');
		expect(formatElapsed(0)).toBe('00:00');
		expect(formatElapsed(12 * 60_000 + 5_999)).toBe('12:05');
		expect(formatElapsed(3_723_000)).toBe('1:02:03');
	});
});

describe('figures in the active language (spec localization)', () => {
	it('sizes and counts follow the language', () => {
		const nb = (text: string) => text.replace(' ', NBSP);
		expect(formatBytes(41.2e9, 'es')).toBe(nb('41,2 GB'));
		expect(formatBytes(41.2e9, 'en')).toBe(nb('41.2 GB'));
		expect(formatCount(1_284_311, 'es')).toBe('1.284.311');
		expect(formatCount(1_284_311, 'en')).toBe('1,284,311');
	});
});

describe('formatCompactCount', () => {
	it('groups below a million and shows millions with one decimal', () => {
		expect(formatCompactCount(2014, 'es')).toBe('2.014');
		expect(formatCompactCount(284_311, 'en')).toBe('284,311');
		expect(formatCompactCount(1_912_345, 'es')).toBe(`1,9${NBSP}M`);
		expect(formatCompactCount(1_912_345, 'en')).toBe('1.9M');
		expect(formatCompactCount(999_999, 'es')).toBe(`1,0${NBSP}M`);
	});
});
