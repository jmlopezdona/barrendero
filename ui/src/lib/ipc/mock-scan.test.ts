import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMockBackend } from './mock.ts';
import {
	MOCK_SCAN_ERROR,
	SCAN_FIXTURES,
	STOP_DELAY_MS,
	countByReason,
	progressAt,
	type Clock,
	type ScanFixture
} from './mock-scan.ts';
import type { Kind, ScanEvent, ScanFolder } from './types.ts';

const KINDS: Kind[] = ['sys', 'docs', 'cache', 'dev', 'media', 'apps'];

/** A clock that only moves when told to. */
function manualClock() {
	let now = 0;
	let seq = 0;
	let timers: { at: number; seq: number; every: number | null; run: () => void; id: number }[] = [];
	const add = (ms: number, every: number | null, run: () => void) => {
		const id = ++seq;
		timers.push({ at: now + ms, seq: id, every, run, id });
		return () => {
			timers = timers.filter((t) => t.id !== id);
		};
	};
	const clock: Clock = {
		every: (ms, run) => add(ms, ms, run),
		after: (ms, run) => add(ms, null, run)
	};
	function advance(ms: number) {
		const end = now + ms;
		for (;;) {
			const due = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at || a.seq - b.seq)[0];
			if (!due) break;
			now = due.at;
			if (due.every === null) timers = timers.filter((t) => t !== due);
			else due.at += due.every;
			due.run();
		}
		now = end;
	}
	return { clock, advance };
}

function setup(scenario: string | null, drives = 'macos', at: number | null = null) {
	const { clock, advance } = manualClock();
	const backend = createMockBackend(drives, { scenario, at, clock });
	const events: ScanEvent[] = [];
	return { backend, events, advance, onEvent: (e: ScanEvent) => events.push(e) };
}

/** The contract of the real backend: one `started`, monotonic progress, one final message. */
function assertContract(events: ScanEvent[]) {
	expect(events[0].kind).toBe('started');
	const finals = events.filter((e) => e.kind === 'finished' || e.kind === 'failed');
	expect(finals).toHaveLength(1);
	expect(events.at(-1)).toBe(finals[0]);
	const progress = events.filter((e) => e.kind === 'progress');
	for (let i = 1; i < progress.length; i += 1) {
		const [a, b] = [progress[i - 1], progress[i]];
		expect(b.bytes).toBeGreaterThanOrEqual(a.bytes);
		expect(b.files).toBeGreaterThanOrEqual(a.files);
		expect(b.elapsedMs).toBeGreaterThanOrEqual(a.elapsedMs);
		for (const folder of b.largest) {
			const before = a.largest.find((f) => f.path === folder.path);
			if (before) expect(folder.bytes).toBeGreaterThanOrEqual(before.bytes);
		}
	}
}

function assertFixture(fixture: ScanFixture) {
	expect(fixture.durationMs).toBeGreaterThan(0);
	for (const key of ['bytes', 'files', 'dirs'] as const) {
		expect(Number.isInteger(fixture.totals[key])).toBe(true);
	}
	for (const folder of fixture.largest) {
		expect(typeof folder.path).toBe('string');
		expect(folder.bytes).toBeGreaterThan(0);
		expect(folder.from).toBeGreaterThanOrEqual(0);
		expect(folder.from).toBeLessThan(1);
		expect(KINDS).toContain(folder.kind);
	}
	expect(fixture.paths.length).toBeGreaterThan(0);
	for (const folder of fixture.unreadable) {
		expect(['restricted', 'denied', 'other']).toContain(folder.reason);
		expect(folder.path).not.toBe('');
	}
}

describe('scan fixtures', () => {
	it('match the expected shape', () => {
		for (const fixture of Object.values(SCAN_FIXTURES)) assertFixture(fixture);
		// As in the boards: with Full Disk Access, 6 protected by macOS (SIP) and 31 denied
		// (02.2); without it, 193 and 4 (02.7); on Windows, 12 denied (02.6).
		expect(countByReason(SCAN_FIXTURES.warnings.unreadable)).toEqual({
			restricted: 6,
			denied: 31,
			other: 0
		});
		expect(countByReason(SCAN_FIXTURES['no-access'].unreadable)).toEqual({
			restricted: 193,
			denied: 4,
			other: 0
		});
		expect(countByReason(SCAN_FIXTURES.windows.unreadable)).toEqual({
			restricted: 0,
			denied: 12,
			other: 0
		});
		expect(SCAN_FIXTURES.unmounted.failAt).toBe(40);
	});

	it('progress follows the fixture and grows', () => {
		const fixture = SCAN_FIXTURES.normal;
		const half = progressAt(fixture, 0.5);
		const end = progressAt(fixture, 1);
		expect(half.bytes).toBe(Math.round(fixture.totals.bytes / 2));
		expect(end.largest.map((f: ScanFolder) => f.path)[0]).toBe(
			'/Users/jomalopez/Library/Developer'
		);
		expect(end.largest).toHaveLength(6);
		expect(end.largest.map((f) => f.kind)).toEqual([
			'dev',
			'media',
			'sys',
			'cache',
			'dev',
			'cache'
		]);
		expect(end.largest.every((f, i, all) => i === 0 || all[i - 1].bytes >= f.bytes)).toBe(true);
	});
});

describe('simulated scan', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('normal: started, progress and one finished, in about 34 s', async () => {
		const { backend, events, advance, onEvent } = setup(null);
		const id = await backend.startScan('/', onEvent);
		expect(id).toBe(1);
		advance(40_000);
		assertContract(events);
		const started = events[0];
		expect(started).toMatchObject({
			kind: 'started',
			scanId: 1,
			root: '/',
			usedBytes: 782_300_000_000
		});
		expect(events.at(-1)).toMatchObject({ kind: 'finished', complete: true });
		expect(events.filter((e) => e.kind === 'progress').length).toBeGreaterThan(150);
	});

	it('warnings: each unreadable folder is reported once', async () => {
		const { backend, events, advance, onEvent } = setup('warnings');
		await backend.startScan('/', onEvent);
		advance(40_000);
		assertContract(events);
		const reported = events.flatMap((e) => (e.kind === 'progress' ? e.newUnreadable : []));
		expect(reported).toEqual(SCAN_FIXTURES.warnings.unreadable);
		const progress = events.filter((e) => e.kind === 'progress');
		for (const event of progress) {
			const { restricted, denied, other } = event.unreadableByReason;
			expect(restricted + denied + other).toBe(event.unreadable);
		}
		expect(events.at(-1)).toMatchObject({
			kind: 'finished',
			unreadable: 37,
			unreadableByReason: { restricted: 6, denied: 31, other: 0 }
		});
	});

	it('windows is chosen for a Windows drive', async () => {
		const { backend, events, advance, onEvent } = setup(null, 'windows');
		await backend.startScan('C:\\', onEvent);
		advance(40_000);
		assertContract(events);
		const last = events.filter((e) => e.kind === 'progress').at(-1);
		expect(last?.kind === 'progress' && last.largest[0].path).toBe(
			'C:\\Users\\jomalopez\\AppData\\Local'
		);
	});

	it('unmounted fails at 40 %', async () => {
		const { backend, events, advance, onEvent } = setup('unmounted');
		await backend.startScan('/Volumes/Samsung T7', onEvent);
		advance(40_000);
		assertContract(events);
		const final = events.at(-1);
		expect(final).toMatchObject({ kind: 'failed', reason: 'unmounted' });
		const last = events.filter((e) => e.kind === 'progress').at(-1);
		expect(last?.kind === 'progress' && last.bytes / 640_500_000_000).toBeLessThan(0.4);
	});

	it('error rejects startScan', async () => {
		const { backend, onEvent } = setup('error');
		await expect(backend.startScan('/', onEvent)).rejects.toEqual(MOCK_SCAN_ERROR);
		expect(MOCK_SCAN_ERROR).toEqual({ code: 'driveUnresponsive' });
	});

	it('running rejects startScan as if another scan were running', async () => {
		const { backend, onEvent } = setup('running');
		await expect(backend.startScan('/', onEvent)).rejects.toEqual({ code: 'alreadyRunning' });
	});

	it('a drive without space or not listed is rejected, like the real backend', async () => {
		const { backend, onEvent } = setup(null, 'unresponsive');
		await expect(backend.startScan('/Volumes/Backups', onEvent)).rejects.toEqual({
			code: 'driveUnresponsive'
		});
		await expect(backend.startScan('Z:\\', onEvent)).rejects.toEqual({ code: 'driveGone' });
	});

	it('one scan at a time', async () => {
		const { backend, onEvent, advance } = setup(null);
		await backend.startScan('/', onEvent);
		await expect(backend.startScan('/', onEvent)).rejects.toEqual({ code: 'alreadyRunning' });
		advance(40_000);
		await expect(backend.startScan('/', onEvent)).resolves.toBe(2);
	});

	it('cancelScan ends with finished and complete: false after a short delay', async () => {
		const { backend, events, advance, onEvent } = setup(null);
		const id = await backend.startScan('/', onEvent);
		advance(5_000);
		await backend.cancelScan(id);
		advance(STOP_DELAY_MS - 1);
		expect(events.some((e) => e.kind === 'finished')).toBe(false);
		advance(1);
		assertContract(events);
		expect(events.at(-1)).toMatchObject({ kind: 'finished', complete: false });
		advance(20_000);
		expect(events.filter((e) => e.kind === 'finished')).toHaveLength(1);
	});

	it('at freezes the scan at a percentage; 0 only sends started', async () => {
		const frozen = setup(null, 'macos', 62);
		await frozen.backend.startScan('/', frozen.onEvent);
		frozen.advance(60_000);
		expect(frozen.events.map((e) => e.kind)).toEqual(['started', 'progress']);
		const p = frozen.events[1];
		expect(p.kind === 'progress' && Math.floor((p.bytes / 782_300_000_000) * 100)).toBe(62);

		const start = setup(null, 'macos', 0);
		await start.backend.startScan('/', start.onEvent);
		start.advance(60_000);
		expect(start.events.map((e) => e.kind)).toEqual(['started']);
	});

	it('the controls drive the scan; removing the drive fails it as unmounted', async () => {
		vi.stubGlobal('window', {});
		const { backend, events, advance, onEvent } = setup(null, 'macos', 0);
		await backend.startScan('/Volumes/Samsung T7', onEvent);
		advance(0);
		window.__barrenderoMock?.scan.advanceTo(30);
		advance(0);
		window.__barrenderoMock?.setDrives('single');
		advance(0);
		assertContract(events);
		expect(events.at(-1)).toMatchObject({ kind: 'failed', reason: 'unmounted' });
	});

	it('instant finishes at once', async () => {
		const { backend, events, advance, onEvent } = setup('instant');
		await backend.startScan('/', onEvent);
		advance(0);
		assertContract(events);
		expect(events.at(-1)).toMatchObject({ kind: 'finished', complete: true });
	});
});
