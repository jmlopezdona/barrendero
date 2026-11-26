import { describe, expect, it } from 'vitest';
import { SAVED_FIXTURE, createMockBackend } from './mock.ts';
import type { Clock } from './mock-scan.ts';

const NOW = 1_800_000_000_000;
const DAY = 86_400_000;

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

describe('mock saved scans (add-scan-cache)', () => {
	it('has none without ?saved', async () => {
		await expect(createMockBackend('macos', { now: () => NOW }).listSavedScans()).resolves.toEqual(
			[]
		);
	});

	it('lists the fixture for the mounted drives, as in the boards', async () => {
		const mac = await createMockBackend('macos', {
			saved: 'some',
			now: () => NOW
		}).listSavedScans();
		expect(mac).toEqual([
			{ driveId: '/', scannedAt: NOW - 2 * DAY, complete: true },
			{ driveId: '/Volumes/Samsung T7', scannedAt: NOW - 3 * 3_600_000, complete: false }
		]);
		const win = await createMockBackend('windows', {
			saved: 'some',
			now: () => NOW
		}).listSavedScans();
		expect(win.map((s) => s.driveId)).toEqual(['C:\\', 'E:\\']);
		// Every fixture entry is a drive of a fixture.
		expect(Object.keys(SAVED_FIXTURE).sort()).toEqual(['/', '/Volumes/Samsung T7', 'C:\\', 'E:\\']);
	});

	it('opens a saved scan with its date, in place of the open one', async () => {
		const backend = createMockBackend('macos', { saved: 'some', now: () => NOW });
		const id = await backend.openSavedScan('/');
		const summary = await backend.getTreeSummary(id);
		expect(summary.scannedAt).toBe(NOW - 2 * DAY);
		expect(summary.complete).toBe(true);
		const partial = await backend.openSavedScan('/Volumes/Samsung T7');
		expect((await backend.getTreeSummary(partial)).complete).toBe(false);
		await expect(backend.getTreeSummary(id)).rejects.toEqual({ code: 'scanNotOpen' });
	});

	it('refuses with codes', async () => {
		const backend = createMockBackend('macos', { saved: 'some', now: () => NOW });
		await expect(backend.openSavedScan('/Volumes/Backups')).rejects.toEqual({
			code: 'noSavedScan'
		});
		await expect(backend.openSavedScan('/Volumes/Otra')).rejects.toEqual({ code: 'driveGone' });
	});

	it('a damaged one is refused once and discarded', async () => {
		const backend = createMockBackend('macos', { saved: 'damaged', now: () => NOW });
		await expect(backend.openSavedScan('/')).rejects.toEqual({ code: 'damaged' });
		expect((await backend.listSavedScans()).map((s) => s.driveId)).toEqual(['/Volumes/Samsung T7']);
		await expect(backend.openSavedScan('/')).rejects.toEqual({ code: 'noSavedScan' });
	});

	it('a scan that ends is saved, partial or not, and refuses opening while it runs', async () => {
		const { clock, flush } = instantClock();
		let time = NOW;
		const backend = createMockBackend('macos', { scenario: 'instant', clock, now: () => time });
		const id = await backend.startScan('/', () => {});
		await expect(backend.openSavedScan('/')).rejects.toEqual({ code: 'alreadyRunning' });
		flush();
		expect(await backend.listSavedScans()).toEqual([
			{ driveId: '/', scannedAt: NOW, complete: true }
		]);
		expect((await backend.getTreeSummary(id)).scannedAt).toBe(NOW);
		time += DAY;
		const reopened = await backend.openSavedScan('/');
		expect((await backend.getTreeSummary(reopened)).scannedAt).toBe(NOW);
	});
});
