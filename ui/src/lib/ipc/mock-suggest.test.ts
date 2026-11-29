// The cleanup suggestions of the simulated backend (add-suggestion-rules, D6): the same contract
// as `get_suggestions`, computed from the simulated tree.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createMockBackend, type MockScanSettings } from './mock.ts';
import type { Clock } from './mock-scan.ts';
import {
	EXCLUDED_SUGGESTION_FIXTURES,
	SUGGESTION_FIXTURES,
	suggestionFixtureFor,
	suggestionsFor,
	type SuggestionFixture
} from './mock-suggest.ts';
import { treeFor } from './mock-tree.ts';

/** The ids of `rules/suggestions.toml`, the file built into the core. */
const BUILTIN_RULE_IDS = [
	...readFileSync(new URL('../../../../rules/suggestions.toml', import.meta.url), 'utf8').matchAll(
		/^id = "([^"]+)"$/gm
	)
].map((m) => m[1]);

/** A clock that runs every timer at once, oldest first. */
function instantClock(): { clock: Clock; flush: () => void } {
	const queue: (() => void)[] = [];
	return {
		clock: {
			every: () => () => {},
			after: (_ms, run) => {
				queue.push(run);
				return () => {};
			}
		},
		flush: () => {
			while (queue.length) queue.shift()?.();
		}
	};
}

async function finishedScan(drive: string, drives: string, settings: MockScanSettings = {}) {
	const { clock, flush } = instantClock();
	const backend = createMockBackend(drives, { scenario: 'instant', clock, ...settings });
	const id = await backend.startScan(drive, () => {});
	flush();
	return { backend, id };
}

describe('suggestion fixtures', () => {
	for (const [system, excluded] of [
		['macos', false],
		['windows', false],
		['macos', true],
		['windows', true]
	] as const) {
		const fixtures = excluded ? EXCLUDED_SUGGESTION_FIXTURES : SUGGESTION_FIXTURES;
		it(`every path of ${system}${excluded ? ' (excluded)' : ''} is a free folder of its tree`, () => {
			// The macOS fixture also names the folders of the demo tree (prepare-public-release):
			// each path belongs to one of the trees of its system.
			const trees =
				system === 'windows'
					? [treeFor('windows', 'C:\\')]
					: [treeFor('macos', '/'), treeFor('demo', '/')];
			for (const entry of fixtures[system]) {
				// A rule with nothing to delete names its folder and says what it left out.
				expect(entry.paths === undefined, entry.rule).toBe(entry.folder !== undefined);
				for (const path of entry.paths ?? []) {
					const tree = trees.find((t) => t.find(path) !== null);
					expect(tree, path).toBeDefined();
					const detail = tree!.detail(tree!.find(path)!);
					expect(detail.protected, path).toBe(false);
					expect(detail.isFile, path).toBe(false);
				}
				expect(['dev', 'caches', 'system', 'downloads']).toContain(entry.group);
				expect(['safe', 'review']).toContain(entry.safety);
			}
		});
	}

	it('every rule of the fixtures is a rule of rules/suggestions.toml', () => {
		expect(BUILTIN_RULE_IDS.length).toBeGreaterThan(10);
		for (const entry of [
			...SUGGESTION_FIXTURES.macos,
			...SUGGESTION_FIXTURES.windows,
			...EXCLUDED_SUGGESTION_FIXTURES.macos,
			...EXCLUDED_SUGGESTION_FIXTURES.windows
		]) {
			expect(BUILTIN_RULE_IDS).toContain(entry.rule);
		}
	});

	it('the system goes by the root of the tree', () => {
		expect(suggestionFixtureFor('C:\\')).toBe(SUGGESTION_FIXTURES.windows);
		expect(suggestionFixtureFor('/')).toBe(SUGGESTION_FIXTURES.macos);
	});
});

describe('suggestionsFor', () => {
	it('adds up several folders, finds their common folder and sorts by size', () => {
		const tree = treeFor('macos', '/');
		const fixture: SuggestionFixture[] = [
			{
				rule: 'node-modules',
				group: 'dev',
				safety: 'safe',
				paths: [
					'/Users/jomalopez/Development/work/mobile-app',
					'/Users/jomalopez/Development/personal/utils',
					'/Users/jomalopez/Development/nowhere'
				],
				olderThanDays: 60
			},
			...SUGGESTION_FIXTURES.macos.filter((s) => s.rule !== 'node-modules')
		];
		const list = suggestionsFor(tree, fixture);
		expect(list.items.map((s) => s.rule)).toEqual([
			'xcode-derived-data',
			'node-modules',
			'user-caches',
			'simulator-caches',
			'xcode-archives'
		]);
		const modules = list.items[1];
		expect(modules).toMatchObject({
			bytes: 27.2e9 + 4.2e9,
			folders: 2,
			commonPath: '/Users/jomalopez/Development',
			olderThanDays: 60
		});
		expect(modules.nodes).toEqual([
			tree.find('/Users/jomalopez/Development/work/mobile-app'),
			tree.find('/Users/jomalopez/Development/personal/utils')
		]);
		expect(list.items[0]).toMatchObject({
			bytes: 41.2e9,
			folders: 1,
			commonPath: '/Users/jomalopez/Library/Developer/DerivedData'
		});
	});

	it('uses the separator of Windows', () => {
		const list = suggestionsFor(treeFor('windows', 'C:\\'), SUGGESTION_FIXTURES.windows);
		expect(list.items.map((s) => [s.rule, s.commonPath, s.folders])).toEqual([
			['node-modules', 'C:\\Users\\jomalopez\\source', 2],
			['user-temp', 'C:\\Users\\jomalopez\\AppData\\Local\\Temp', 1],
			['nuget-cache', 'C:\\Users\\jomalopez\\.nuget', 1]
		]);
	});

	it('a tree without those folders gives none', () => {
		expect(suggestionsFor(treeFor('edge-cases', '/'), SUGGESTION_FIXTURES.macos).items).toEqual([]);
		expect(suggestionsFor(treeFor('huge', '/'), SUGGESTION_FIXTURES.macos).items).toEqual([]);
	});
});

describe('getSuggestions of the simulated backend', () => {
	it('gives the suggestions of the open scan', async () => {
		const { backend, id } = await finishedScan('/', 'macos');
		const list = await backend.getSuggestions(id);
		expect(list.generation).toBe(0);
		expect(list.items.map((s) => [s.rule, s.bytes])).toEqual([
			['xcode-derived-data', 41.2e9],
			['user-caches', 29.4e9],
			['node-modules', 18.4e9],
			['simulator-caches', 6.1e9],
			['xcode-archives', 3.2e9]
		]);
		// The boards of docs/design-hifi/04-sugerencias-macos.png: 98,3 GB, three node_modules.
		expect(list.items.reduce((sum, s) => sum + s.bytes, 0)).toBeCloseTo(98.3e9, -6);
		expect(list.items.find((s) => s.rule === 'node-modules')).toMatchObject({
			folders: 3,
			commonPath: '/Users/jomalopez/Development',
			olderThanDays: 60
		});
		expect(list.items.find((s) => s.rule === 'xcode-archives')?.safety).toBe('review');
	});

	it('a deleted suggestion goes away, with the new generation', async () => {
		const { backend, id } = await finishedScan('/', 'macos');
		const [derived] = (await backend.getSuggestions(id)).items;
		await backend.deleteNodes(id, derived.nodes, 'trash', () => {});
		const list = await backend.getSuggestions(id);
		expect(list.generation).toBe(1);
		expect(list.items.map((s) => s.rule)).toEqual([
			'user-caches',
			'node-modules',
			'simulator-caches',
			'xcode-archives'
		]);
	});

	it('on Windows', async () => {
		const { backend, id } = await finishedScan('C:\\', 'windows');
		const list = await backend.getSuggestions(id);
		expect(list.items.map((s) => s.rule)).toEqual(['node-modules', 'user-temp', 'nuget-cache']);
		expect(list.items.reduce((sum, s) => sum + s.bytes, 0)).toBeCloseTo(30.3e9, -6);
	});

	it('&suggestFail=once fails only the first time (add-suggestions-screen)', async () => {
		const { backend, id } = await finishedScan('/', 'macos', { suggestFail: 'once' });
		await expect(backend.getSuggestions(id)).rejects.toMatchObject({ code: 'failed' });
		expect((await backend.getSuggestions(id)).items.length).toBeGreaterThan(0);
	});

	it('with what the rules left out, ?suggest=excluded (add-suggestion-exclusions)', async () => {
		const { backend, id } = await finishedScan('/', 'macos', { suggest: 'excluded' });
		const list = await backend.getSuggestions(id);
		// The same as without exclusions, and the one with nothing to delete at the end.
		expect(list.items.map((s) => s.rule)).toEqual([
			'xcode-derived-data',
			'user-caches',
			'node-modules',
			'simulator-caches',
			'xcode-archives',
			'user-logs'
		]);
		expect(list.items[1].excluded).toEqual({ unreadable: 12, protected: 0, protectedBytes: 0 });
		expect(list.items[0].excluded).toEqual({ unreadable: 0, protected: 0, protectedBytes: 0 });
		expect(list.items[5]).toMatchObject({
			nodes: [],
			bytes: 0,
			folders: 1,
			commonPath: '/Users/jomalopez/Library/Logs',
			excluded: { unreadable: 1, protected: 0, protectedBytes: 0 }
		});
	});

	it('?suggest=excluded on Windows: Windows Update, protected', async () => {
		const { backend, id } = await finishedScan('C:\\', 'windows', { suggest: 'excluded' });
		const list = await backend.getSuggestions(id);
		expect(list.items.map((s) => s.rule)).toEqual([
			'node-modules',
			'user-temp',
			'nuget-cache',
			'windows-update'
		]);
		expect(list.items[1].excluded.unreadable).toBe(3);
		expect(list.items[3]).toMatchObject({
			nodes: [],
			bytes: 0,
			commonPath: 'C:\\Windows\\SoftwareDistribution\\Download',
			excluded: { unreadable: 0, protected: 1, protectedBytes: 7.2e9 }
		});
	});

	it('a rule whose nodes were all deleted keeps saying what it left out', () => {
		const tree = treeFor('macos', '/');
		const fixture: SuggestionFixture[] = [
			{
				rule: 'user-caches',
				group: 'caches',
				safety: 'safe',
				paths: ['/Users/jomalopez/nowhere'],
				olderThanDays: null,
				excluded: { unreadable: 2, protected: 0, protectedBytes: 0 }
			},
			{
				rule: 'user-logs',
				group: 'system',
				safety: 'safe',
				folder: '/Users/jomalopez/Library/Logs',
				olderThanDays: null,
				// A small protected folder: under the minimum, nothing to say.
				excluded: { unreadable: 0, protected: 1, protectedBytes: 3_000_000 }
			}
		];
		const list = suggestionsFor(tree, fixture);
		expect(list.items.map((s) => [s.rule, s.nodes, s.excluded.unreadable])).toEqual([
			['user-caches', [], 2]
		]);
	});

	it('none with ?suggest=none', async () => {
		const { backend, id } = await finishedScan('/', 'macos', { suggest: 'none' });
		expect((await backend.getSuggestions(id)).items).toEqual([]);
	});

	it('rejects with failed with &suggestFail, and scanNotOpen without the scan', async () => {
		const { backend, id } = await finishedScan('/', 'macos', { suggestFail: true });
		await expect(backend.getSuggestions(id)).rejects.toMatchObject({ code: 'failed' });
		await expect(backend.getSuggestions(id + 1)).rejects.toEqual({ code: 'scanNotOpen' });
	});
});
