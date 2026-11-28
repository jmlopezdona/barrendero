// The same cases as `ai::drop_rule_overlaps` and `ai::drive_drift` in the core
// (add-ai-drive-analysis, D3 and D4).
import { describe, expect, it } from 'vitest';
import { driveDrift, dropRuleOverlaps, type Placed } from './drive-checks.ts';

const GB = 1_000_000_000;
const HOME = '/Users/ana';

/** DerivedData's contents (41 GB) and ~/Library/Caches/com.app (2 GB), as the rules suggest. */
const RULES: Placed[] = [
	{ path: `${HOME}/Library/Developer/Xcode/DerivedData/App-abc`, bytes: 30 * GB },
	{ path: `${HOME}/Library/Developer/Xcode/DerivedData/Lib-def`, bytes: 11 * GB },
	{ path: `${HOME}/Library/Caches/com.app`, bytes: 2 * GB }
];

const rec = (path: string, bytes: number) => ({ path: `${HOME}/${path}`, bytes });

function kept(recs: Placed[], rules: Placed[] = RULES) {
	const out = dropRuleOverlaps(recs, rules, '/');
	return { paths: out.kept.map((r) => r.path.slice(HOME.length + 1)), dropped: out.dropped };
}

describe('dropRuleOverlaps', () => {
	it('drops a recommendation equal to a node of the rules', () => {
		expect(
			kept([
				rec('Library/Developer/Xcode/DerivedData/App-abc', 30 * GB),
				rec('Downloads/Instaladores', 12 * GB)
			])
		).toEqual({ paths: ['Downloads/Instaladores'], dropped: 1 });
	});

	it('drops one inside a node of the rules', () => {
		expect(kept([rec('Library/Caches/com.app/Cache.db', GB)])).toEqual({ paths: [], dropped: 1 });
	});

	it('drops one that is mostly nodes of the rules', () => {
		expect(
			kept([
				rec('Library/Developer', 45 * GB),
				rec('Library/Developer/Xcode/DerivedData', 41 * GB),
				rec('Library/Containers/docker', 23 * GB)
			])
		).toEqual({ paths: ['Library/Containers/docker'], dropped: 2 });
	});

	it('keeps a folder that holds a small suggestion', () => {
		const small: Placed[] = [
			{ path: `${HOME}/Library/Caches/com.app`, bytes: 2 * GB },
			{ path: `${HOME}/Library/Developer/Xcode/DerivedData/App-abc`, bytes: GB },
			{ path: `${HOME}/Library/Developer/Xcode/DerivedData/Lib-def`, bytes: GB }
		];
		expect(kept([rec('Library', 29 * GB)], small)).toEqual({ paths: ['Library'], dropped: 0 });
		expect(kept([rec('Library/Caches', 2 * GB)], small)).toEqual({ paths: [], dropped: 1 });
	});

	it('does not take a sibling with a longer name for a folder inside', () => {
		expect(kept([rec('Library/Caches/com.app2', 5 * GB)])).toEqual({
			paths: ['Library/Caches/com.app2'],
			dropped: 0
		});
	});

	it('works with the separator of Windows', () => {
		const out = dropRuleOverlaps(
			[
				{ path: 'C:\\Users\\ana\\AppData\\Local\\Temp\\x', bytes: GB },
				{ path: 'C:\\Users\\ana\\Downloads', bytes: GB }
			],
			[{ path: 'C:\\Users\\ana\\AppData\\Local\\Temp', bytes: 9 * GB }],
			'\\'
		);
		expect(out.kept.map((r) => r.path)).toEqual(['C:\\Users\\ana\\Downloads']);
		expect(out.dropped).toBe(1);
	});

	it('without suggestions of the rules keeps everything', () => {
		expect(kept([rec('Library/Developer', 45 * GB)], [])).toEqual({
			paths: ['Library/Developer'],
			dropped: 0
		});
	});
});

describe('driveDrift', () => {
	it('drifts past 5 % of what was used or 10 GB', () => {
		// 776 GB used: 5 % is 38.8 GB, so the 10 GB decide.
		expect(driveDrift(776 * GB, 776 * GB)).toBeNull();
		expect(driveDrift(776 * GB, 786 * GB)).toBeNull();
		expect(driveDrift(776 * GB, 787 * GB)).toBe(11 * GB);
		expect(driveDrift(776 * GB, 696 * GB)).toBe(-80 * GB);
		// 100 GB used: 5 % (5 GB) decides before the 10 GB.
		expect(driveDrift(100 * GB, 105 * GB)).toBeNull();
		expect(driveDrift(100 * GB, 106 * GB)).toBe(6 * GB);
		expect(driveDrift(100 * GB, 94 * GB)).toBe(-6 * GB);
		expect(driveDrift(0, 0)).toBeNull();
		expect(driveDrift(0, 1)).toBe(1);
	});
});
