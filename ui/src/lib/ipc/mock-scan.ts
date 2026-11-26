// Simulated scan for the mock backend (add-scan-progress, D9). Plays a fixture of
// `ui/fixtures/scan/` as `ScanEvent`s, with the same contract as the real backend: one
// `started`, `progress` that never goes back, and one `finished` or `failed`.

import noAccess from '../../../fixtures/scan/no-access.json' with { type: 'json' };
import normal from '../../../fixtures/scan/normal.json' with { type: 'json' };
import unmounted from '../../../fixtures/scan/unmounted.json' with { type: 'json' };
import warnings from '../../../fixtures/scan/warnings.json' with { type: 'json' };
import windows from '../../../fixtures/scan/windows.json' with { type: 'json' };
import type {
	Kind,
	ScanEvent,
	ScanFolder,
	ScanProgress,
	StartScanError,
	UnreadableCounts,
	UnreadableFolder
} from './types.ts';

/**
 * A folder of the «largest» list: its final size, when (0–1 of the scan) it starts and stops
 * growing (`to`, 1 by default), and its content type (from the rules of D1 of
 * `add-folder-views`; the mock does not classify).
 */
export interface FixtureFolder {
	path: string;
	bytes: number;
	from: number;
	to?: number;
	kind: Kind;
}

export interface ScanFixture {
	description: string;
	durationMs: number;
	/** The scan fails as unmounted at this percentage of the used space. */
	failAt?: number;
	totals: { bytes: number; files: number; dirs: number };
	largest: FixtureFolder[];
	/** Paths shown as «being read», in turn. */
	paths: string[];
	/** The unreadable folders, with their reason (add-permissions-onboarding), in the order found. */
	unreadable: UnreadableFolder[];
}

/** JSON imports type `kind` as `string`: cast here, checked by `mock-scan.test.ts`. */
export const SCAN_FIXTURES = {
	normal,
	warnings,
	windows,
	unmounted,
	'no-access': noAccess,
	// add-explorer-scan-notices: more unreadable folders than the Explorer's list shows (200).
	'many-unreadable': {
		...noAccess,
		description: 'Como `no-access`, con 250 carpetas sin permiso más (447 en total)',
		unreadable: [
			...noAccess.unreadable,
			...Array.from({ length: 250 }, (_, i) => ({
				path: `/private/var/folders/zz/locked-${String(i + 1).padStart(3, '0')}`,
				reason: 'denied'
			}))
		]
	}
} as Record<string, ScanFixture>;

/** How many of `folders` there are for each reason. Pure. */
export function countByReason(folders: readonly UnreadableFolder[]): UnreadableCounts {
	const counts: UnreadableCounts = { restricted: 0, denied: 0, other: 0 };
	for (const folder of folders) counts[folder.reason] += 1;
	return counts;
}

/** Rejection of `startScan` in the `error` scenario. */
export const MOCK_SCAN_ERROR: StartScanError = { code: 'driveUnresponsive' };

/** Interval between progress messages, like the real backend. */
export const TICK_MS = 100;

/** How long stopping takes, so the «Cancelando…» state can be seen and tested. */
export const STOP_DELAY_MS = 400;

/** Timers, injectable for tests. */
export interface Clock {
	every(ms: number, run: () => void): () => void;
	after(ms: number, run: () => void): () => void;
}

export const realClock: Clock = {
	every(ms, run) {
		const id = setInterval(run, ms);
		return () => clearInterval(id);
	},
	after(ms, run) {
		const id = setTimeout(run, ms);
		return () => clearTimeout(id);
	}
};

const LARGEST_COUNT = 6;
const UNREADABLE_BY = 0.45;

/** The progress of `fixture` at `fraction` (0–1) of its scan. Pure. */
export function progressAt(fixture: ScanFixture, fraction: number, reported = 0): ScanProgress {
	const f = Math.min(Math.max(fraction, 0), 1);
	const largest: ScanFolder[] = fixture.largest
		.map((folder) => {
			const to = folder.to ?? 1;
			const grown =
				to <= folder.from ? 1 : Math.min(Math.max((f - folder.from) / (to - folder.from), 0), 1);
			return { path: folder.path, bytes: Math.round(folder.bytes * grown), kind: folder.kind };
		})
		.filter((folder) => folder.bytes > 0)
		.sort((a, b) => b.bytes - a.bytes)
		.slice(0, LARGEST_COUNT);
	// The unreadable folders all turn up in the first 45 % of the scan.
	const unreadable = Math.floor(fixture.unreadable.length * Math.min(1, f / UNREADABLE_BY));
	const paths = fixture.paths;
	return {
		bytes: Math.round(fixture.totals.bytes * f),
		files: Math.round(fixture.totals.files * f),
		dirs: Math.round(fixture.totals.dirs * f),
		currentPath: paths[Math.min(paths.length - 1, Math.floor(f * paths.length))] ?? '',
		elapsedMs: Math.round(fixture.durationMs * f),
		largest,
		newUnreadable: fixture.unreadable.slice(reported, Math.max(reported, unreadable)),
		unreadable,
		unreadableByReason: countByReason(fixture.unreadable.slice(0, unreadable))
	};
}

export interface MockScanOptions {
	scanId: number;
	root: string;
	usedBytes: number;
	fixture: ScanFixture;
	/** Freeze at this percentage of the used space (for screenshots); 0 sends only `started`. */
	at?: number | null;
	/** Finish at once. */
	instant?: boolean;
	/** How long stopping takes; `STOP_DELAY_MS` by default. */
	stopDelayMs?: number | null;
	clock?: Clock;
	emit(event: ScanEvent): void;
}

/** One simulated scan. */
export class MockScan {
	readonly scanId: number;
	private readonly options: MockScanOptions;
	private readonly clock: Clock;
	private fraction = 0;
	private reported = 0;
	private ended = false;
	private stopping = false;
	private stopTimer: (() => void) | null = null;
	private stopTicks: (() => void) | null = null;

	constructor(options: MockScanOptions) {
		this.options = options;
		this.scanId = options.scanId;
		this.clock = options.clock ?? realClock;
	}

	/** Fraction of the scan where the walked bytes are `pct` % of the used space. */
	private fractionFor(pct: number): number {
		const { usedBytes, fixture } = this.options;
		return Math.min(1, (usedBytes * pct) / 100 / fixture.totals.bytes);
	}

	start(): void {
		const { emit, root, usedBytes, at, instant, fixture } = this.options;
		emit({ kind: 'started', scanId: this.scanId, root, usedBytes });
		if (instant) {
			this.finish();
			return;
		}
		if (at !== null && at !== undefined) {
			if (at > 0) this.advanceTo(at);
			return;
		}
		const step = TICK_MS / fixture.durationMs;
		this.stopTicks = this.clock.every(TICK_MS, () => {
			if (this.stopping) return;
			this.moveTo(this.fraction + step);
			if (this.fraction >= 1) this.finish();
		});
	}

	private moveTo(fraction: number): void {
		if (this.ended) return;
		const { fixture, emit } = this.options;
		this.fraction = Math.min(1, Math.max(this.fraction, fraction));
		if (fixture.failAt !== undefined && this.fraction >= this.fractionFor(fixture.failAt)) {
			this.unmount();
			return;
		}
		const progress = progressAt(fixture, this.fraction, this.reported);
		this.reported += progress.newUnreadable.length;
		emit({ kind: 'progress', ...progress });
	}

	/** Jumps to `pct` % of the used space (never backwards). */
	advanceTo(pct: number): void {
		this.moveTo(this.fractionFor(pct));
	}

	private end(event: ScanEvent): void {
		if (this.ended) return;
		this.ended = true;
		this.stopTicks?.();
		this.stopTimer?.();
		this.options.emit(event);
	}

	/** Ends the scan complete, with a last progress message with the totals. */
	finish(): void {
		if (this.ended) return;
		this.moveTo(1);
		const { fixture } = this.options;
		this.end({
			kind: 'finished',
			complete: true,
			...fixture.totals,
			unreadable: fixture.unreadable.length,
			unreadableByReason: countByReason(fixture.unreadable),
			elapsedMs: fixture.durationMs
		});
	}

	/** Stops it: after `stopDelayMs`, `finished` with `complete: false`. */
	cancel(): void {
		if (this.ended || this.stopping) return;
		this.stopping = true;
		this.stopTimer = this.clock.after(this.options.stopDelayMs ?? STOP_DELAY_MS, () => {
			const progress = progressAt(this.options.fixture, this.fraction, this.reported);
			this.end({
				kind: 'finished',
				complete: false,
				bytes: progress.bytes,
				files: progress.files,
				dirs: progress.dirs,
				unreadable: progress.unreadable,
				unreadableByReason: progress.unreadableByReason,
				elapsedMs: progress.elapsedMs
			});
		});
	}

	/** The drive disappears. */
	unmount(): void {
		this.end({
			kind: 'failed',
			reason: 'unmounted',
			message: `${this.options.root} was unmounted`
		});
	}

	get isEnded(): boolean {
		return this.ended;
	}
}
