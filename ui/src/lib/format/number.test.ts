import { describe, expect, it } from 'vitest';
import { formatCount, formatElapsed, formatRate } from './number.ts';

const NBSP = ' ';

describe('formatCount', () => {
	it('groups thousands with a dot in Spanish', () => {
		expect(formatCount(1_284_311)).toBe('1.284.311');
		expect(formatCount(212_904)).toBe('212.904');
		expect(formatCount(1234)).toBe('1.234');
		expect(formatCount(999)).toBe('999');
		expect(formatCount(0)).toBe('0');
	});

	it('groups with a comma in English and treats invalid counts as 0', () => {
		expect(formatCount(1_284_311, 'en')).toBe('1,284,311');
		expect(formatCount(-5)).toBe('0');
		expect(formatCount(Number.NaN)).toBe('0');
	});
});

describe('formatRate', () => {
	it('shows thousands and millions of files per second', () => {
		expect(formatRate(61_000)).toBe(`61${NBSP}k/s`);
		expect(formatRate(850)).toBe('850/s');
		expect(formatRate(0)).toBe('0/s');
		expect(formatRate(1_234_000)).toBe(`1,2${NBSP}M/s`);
		expect(formatRate(1_234_000, 'en')).toBe(`1.2${NBSP}M/s`);
		expect(formatRate(999_700)).toBe(`1,0${NBSP}M/s`);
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
