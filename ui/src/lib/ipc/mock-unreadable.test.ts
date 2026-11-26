// The unreadable folders of a simulated scan in the Explorer (add-explorer-scan-notices): the
// same contract as `get_unreadable_folders` and the summary's count by reason.
import { describe, expect, it } from 'vitest';
import { createMockBackend } from './mock.ts';
import type { Clock } from './mock-scan.ts';
import type { Backend } from './types.ts';

/** A clock that runs every timer at once, in order, as if the scan took no time. */
function fastClock(): { clock: Clock; run: () => void } {
	let timers: { at: number; seq: number; every: number | null; run: () => void }[] = [];
	let now = 0;
	let seq = 0;
	const add = (ms: number, every: number | null, run: () => void) => {
		const timer = { at: now + ms, seq: ++seq, every, run };
		timers.push(timer);
		return () => {
			timers = timers.filter((t) => t !== timer);
		};
	};
	return {
		clock: { every: (ms, run) => add(ms, ms, run), after: (ms, run) => add(ms, null, run) },
		run: () => {
			for (let guard = 0; guard < 100_000 && timers.length; guard += 1) {
				const due = [...timers].sort((a, b) => a.at - b.at || a.seq - b.seq)[0];
				now = due.at;
				if (due.every === null) timers = timers.filter((t) => t !== due);
				else due.at += due.every;
				due.run();
				if (timers.every((t) => t.every !== null) && done) break;
			}
		}
	};
}

let done = false;

async function scanned(
	scenario: string,
	drive = '/',
	drives = 'macos',
	extra: { tree?: string } = {}
) {
	done = false;
	const { clock, run } = fastClock();
	const backend = createMockBackend(drives, { scenario, clock, ...extra });
	const id = await backend.startScan(drive, (event) => {
		if (event.kind === 'finished') done = true;
	});
	run();
	// The tree arrives with `finished`, in a timer after it.
	run();
	return { backend, id };
}

async function nodeOf(backend: Backend, id: number, ...names: string[]) {
	let current = (await backend.getTreeSummary(id)).root;
	for (const name of names) {
		const list = await backend.getChildren(id, current, 200);
		current = list.items.find((item) => item.name === name)!.id;
	}
	return current;
}

describe('unreadable folders of a simulated scan', () => {
	it('the summary counts them by reason and the list is sorted by path', async () => {
		const { backend, id } = await scanned('no-access');
		const summary = await backend.getTreeSummary(id);
		expect(summary.unreadable).toBe(197);
		expect(summary.unreadableByReason).toEqual({ restricted: 193, denied: 4, other: 0 });
		const list = await backend.getUnreadableFolders(id, 200);
		expect(list.total).toBe(197);
		expect(list.folders).toHaveLength(197);
		expect(list.generation).toBe(summary.generation);
		const paths = list.folders.map((f) => f.path);
		expect(paths).toEqual([...paths].sort());
		expect(list.folders).toContainEqual({
			path: '/Users/jomalopez/Library/Mail',
			reason: 'restricted'
		});
	});

	it('more than the limit: the first ones by path and the total', async () => {
		const { backend, id } = await scanned('many-unreadable');
		const list = await backend.getUnreadableFolders(id, 200);
		expect(list.folders).toHaveLength(200);
		expect(list.total).toBe(447);
		expect((await backend.getTreeSummary(id)).unreadableByReason).toEqual({
			restricted: 193,
			denied: 254,
			other: 0
		});
	});

	it('a scan without unreadable folders lists none', async () => {
		const { backend, id } = await scanned('normal');
		expect(await backend.getUnreadableFolders(id, 10)).toEqual({
			generation: 0,
			folders: [],
			total: 0
		});
		expect((await backend.getTreeSummary(id)).unreadable).toBe(0);
	});

	it('Windows: paths with backslashes, all denied', async () => {
		const { backend, id } = await scanned('windows', 'C:\\', 'windows');
		const list = await backend.getUnreadableFolders(id, 200);
		expect(list.total).toBe(12);
		expect(list.folders.every((f) => f.path.startsWith('C:\\') && f.reason === 'denied')).toBe(
			true
		);
	});

	it('refuses a bad limit and a closed scan with codes', async () => {
		const { backend, id } = await scanned('no-access');
		await expect(backend.getUnreadableFolders(id, 0)).rejects.toEqual({ code: 'invalidLimit' });
		await expect(backend.getUnreadableFolders(id, 1001)).rejects.toEqual({
			code: 'invalidLimit'
		});
		await backend.closeScan(id);
		await expect(backend.getUnreadableFolders(id, 10)).rejects.toEqual({ code: 'scanNotOpen' });
	});

	it('deleting the folder that holds some takes them out of the list and the counts', async () => {
		const { backend, id } = await scanned('no-access');
		const containers = await nodeOf(backend, id, 'Users', 'jomalopez', 'Library', 'Containers');
		await backend.deleteNodes(id, [containers], 'trash', () => {});
		const summary = await backend.getTreeSummary(id);
		expect(summary.unreadable).toBe(196);
		expect(summary.unreadableByReason.restricted).toBe(192);
		const list = await backend.getUnreadableFolders(id, 200);
		expect(list.folders.some((f) => f.path.includes('/Library/Containers/'))).toBe(false);
	});

	it('a saved scan opened again keeps them', async () => {
		const { backend, id } = await scanned('no-access');
		const before = await backend.getUnreadableFolders(id, 200);
		const reopened = await backend.openSavedScan('/');
		expect(await backend.getUnreadableFolders(reopened, 200)).toEqual(before);
	});

	it('the tree’s own unreadable folders carry their reason', async () => {
		const { backend, id } = await scanned('instant', '/Volumes/Casos extremos', 'edge-cases', {
			tree: 'edge-cases'
		});
		const summary = await backend.getTreeSummary(id);
		expect(summary.unreadable).toBe(1);
		expect(summary.unreadableByReason).toEqual({ restricted: 0, denied: 1, other: 0 });
		const [folder] = (await backend.getUnreadableFolders(id, 10)).folders;
		expect(folder.reason).toBe('denied');
		expect(folder.path.endsWith('/Sin permiso')).toBe(true);
	});
});
