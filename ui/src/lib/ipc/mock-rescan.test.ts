// Scanning a folder again and the drift in the simulated backend (add-folder-rescan): the same
// contract as `rescan_folder`, `cancel_rescan` and `get_scan_drift`.
import { describe, expect, it } from 'vitest';
import { createMockBackend, type MockScanSettings } from './mock.ts';
import type { Clock } from './mock-scan.ts';
import type { Backend, RescanProgress } from './types.ts';

/** A clock whose timers run at once when asked, so that the scan takes no time. */
function fastClock(): { clock: Clock; run: () => void } {
	let timers: { run: () => void; every: boolean }[] = [];
	const add = (every: boolean, run: () => void) => {
		const timer = { run, every };
		timers.push(timer);
		return () => {
			timers = timers.filter((t) => t !== timer);
		};
	};
	return {
		clock: { every: (_ms, run) => add(true, run), after: (_ms, run) => add(false, run) },
		run: () => {
			for (let guard = 0; guard < 1000 && timers.some((t) => !t.every); guard += 1) {
				const due = timers.find((t) => !t.every)!;
				timers = timers.filter((t) => t !== due);
				due.run();
			}
		}
	};
}

async function opened(settings: MockScanSettings = {}) {
	const { clock, run } = fastClock();
	const backend = createMockBackend('macos', { scenario: 'instant', clock, ...settings });
	const id = await backend.startScan('/', () => {});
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

const WEB = ['Users', 'jomalopez', 'Development', 'personal', 'web-portfolio'];

describe('rescanFolder in the mock', () => {
	it('shrinks the folder and its ancestors follow', async () => {
		const { backend, id } = await opened();
		const web = await nodeOf(backend, id, ...WEB);
		const before = await backend.getTreeSummary(id);
		const personal = await nodeOf(backend, id, ...WEB.slice(0, -1));
		const personalBefore = (await backend.getNode(id, personal)).bytes;
		const seen: RescanProgress[] = [];
		const report = await backend.rescanFolder(id, web, (p) => seen.push(p));
		expect(report.gone).toBe(false);
		expect(report.afterBytes).toBe(Math.round(report.beforeBytes / 10));
		expect(report.generation).toBe(before.generation + 1);
		const shrank = report.beforeBytes - report.afterBytes;
		expect((await backend.getTreeSummary(id)).bytes).toBe(before.bytes - shrank);
		expect((await backend.getNode(id, personal)).bytes).toBe(personalBefore - shrank);
		expect((await backend.getNode(id, web)).bytes).toBe(report.afterBytes);
		expect(seen.length).toBeGreaterThan(0);
		expect(seen.at(-1)!.files).toBeGreaterThan(0);
	});

	it('grows the folder with `&rescan=grow`', async () => {
		const { backend, id } = await opened({ rescan: 'grow' });
		const web = await nodeOf(backend, id, ...WEB);
		const report = await backend.rescanFolder(id, web, () => {});
		expect(report.afterBytes).toBe(report.beforeBytes + Math.round(report.beforeBytes / 2));
	});

	it('takes out a folder that is gone', async () => {
		const { backend, id } = await opened({ rescan: 'gone' });
		const web = await nodeOf(backend, id, ...WEB);
		const before = (await backend.getTreeSummary(id)).bytes;
		const report = await backend.rescanFolder(id, web, () => {});
		expect(report).toMatchObject({ gone: true, afterBytes: 0 });
		expect((await backend.getTreeSummary(id)).bytes).toBe(before - report.beforeBytes);
		await expect(backend.getNode(id, web)).rejects.toMatchObject({ code: 'noSuchNode' });
	});

	it('refuses what it cannot do, without changing the tree', async () => {
		for (const [rescan, code] of [
			['notAFolder', 'notAFolder'],
			['busy', 'busy'],
			['fail', 'failed']
		] as const) {
			const { backend, id } = await opened({ rescan });
			const web = await nodeOf(backend, id, ...WEB);
			const before = await backend.getTreeSummary(id);
			await expect(backend.rescanFolder(id, web, () => {})).rejects.toMatchObject({ code });
			const after = await backend.getTreeSummary(id);
			expect([after.bytes, after.generation]).toEqual([before.bytes, before.generation]);
		}
		const { backend, id } = await opened();
		const mov = await nodeOf(
			backend,
			id,
			'Users',
			'jomalopez',
			'Downloads',
			'entrevista-completa.mov'
		);
		await expect(backend.rescanFolder(id, mov, () => {})).rejects.toMatchObject({
			code: 'notAFolder'
		});
		await expect(backend.rescanFolder(id + 1, mov, () => {})).rejects.toMatchObject({
			code: 'scanNotOpen'
		});
	});

	it('cancelling changes nothing, and the next rescan runs', async () => {
		const { backend, id } = await opened({ rescanDelayMs: 40 });
		const web = await nodeOf(backend, id, ...WEB);
		const before = await backend.getTreeSummary(id);
		const running = backend.rescanFolder(id, web, () => {});
		await backend.cancelRescan(id);
		await expect(running).rejects.toMatchObject({ code: 'cancelled' });
		expect((await backend.getTreeSummary(id)).generation).toBe(before.generation);
		await expect(backend.rescanFolder(id, web, () => {})).resolves.toMatchObject({ gone: false });
	});

	it('one change to the tree at a time', async () => {
		const { backend, id } = await opened({ rescanDelayMs: 40 });
		const web = await nodeOf(backend, id, ...WEB);
		const running = backend.rescanFolder(id, web, () => {});
		await expect(backend.rescanFolder(id, web, () => {})).rejects.toMatchObject({ code: 'busy' });
		const utils = await nodeOf(
			backend,
			id,
			'Users',
			'jomalopez',
			'Development',
			'personal',
			'utils'
		);
		await expect(backend.deleteNodes(id, [utils], 'trash', () => {})).rejects.toMatchObject({
			code: 'alreadyDeleting'
		});
		await running;
	});

	it('ends the pending undo', async () => {
		const { backend, id } = await opened();
		const utils = await nodeOf(
			backend,
			id,
			'Users',
			'jomalopez',
			'Development',
			'personal',
			'utils'
		);
		const deleted = await backend.deleteNodes(id, [utils], 'trash', () => {});
		await backend.rescanFolder(id, await nodeOf(backend, id, ...WEB), () => {});
		await expect(backend.undoDelete(id, deleted.undoId!)).rejects.toMatchObject({
			code: 'nothingToUndo'
		});
	});
});

describe('getScanDrift in the mock', () => {
	it('answers what `&drift=` and `setDrift` say', async () => {
		const { backend, id } = await opened();
		expect(await backend.getScanDrift(id)).toEqual({ state: 'current', deltaBytes: 0 });
		const more = await opened({ drift: 'more' });
		expect(await more.backend.getScanDrift(more.id)).toEqual({
			state: 'stale',
			deltaBytes: 12_400_000_000
		});
		const less = await opened({ drift: 'less' });
		expect((await less.backend.getScanDrift(less.id)).deltaBytes).toBe(-8_000_000_000);
		const unknown = await opened({ drift: 'unknown' });
		expect((await unknown.backend.getScanDrift(unknown.id)).state).toBe('unknown');
		await expect(backend.getScanDrift(id + 1)).rejects.toMatchObject({ code: 'scanNotOpen' });
	});
});
