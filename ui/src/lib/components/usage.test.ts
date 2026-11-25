import { describe, expect, it } from 'vitest';
import { usageSegments, WARNING_THRESHOLD } from './usage.ts';

const GB = 1e9;

describe('usageSegments', () => {
	it('splits a stacked bar in order used → Trash → marked → free', () => {
		const s = usageSegments({ total: 1000 * GB, used: 580 * GB, trash: 90 * GB, marked: 110 * GB });
		expect(s.used).toBeCloseTo(58);
		expect(s.trash).toBeCloseTo(9);
		expect(s.marked).toBeCloseTo(11);
		expect(s.free).toBeCloseTo(22);
		expect(s.isWarning).toBe(false);
	});

	it('warns strictly above 85 %', () => {
		expect(WARNING_THRESHOLD).toBe(85);
		expect(usageSegments({ total: 100, used: 85 }).isWarning).toBe(false);
		expect(usageSegments({ total: 100, used: 91 }).isWarning).toBe(true);
		expect(usageSegments({ total: 100, used: 80, trash: 6 }).isWarning).toBe(true);
	});

	it('treats negative values as zero', () => {
		const s = usageSegments({ total: 100, used: -10, trash: 20, marked: -5 });
		expect(s).toEqual({ used: 0, trash: 20, marked: 0, free: 80, isWarning: false });
	});

	it('never overflows the bar when the sum exceeds the capacity', () => {
		const s = usageSegments({ total: 100, used: 70, trash: 20, marked: 30 });
		expect(s.used).toBe(70);
		expect(s.trash).toBe(20);
		expect(s.marked).toBe(10);
		expect(s.free).toBe(0);
		expect(s.used + s.trash + s.marked + s.free).toBe(100);
	});

	it('clamps a single segment above the capacity', () => {
		expect(usageSegments({ total: 100, used: 250 })).toMatchObject({ used: 100, free: 0 });
	});

	it('draws an empty bar with a zero or invalid capacity', () => {
		const empty = { used: 0, trash: 0, marked: 0, free: 100, isWarning: false };
		expect(usageSegments({ total: 0, used: 10 })).toEqual(empty);
		expect(usageSegments({ total: Number.NaN, used: 10 })).toEqual(empty);
		expect(usageSegments({ total: 100, used: Number.NaN })).toMatchObject({ used: 0, free: 100 });
	});
});
