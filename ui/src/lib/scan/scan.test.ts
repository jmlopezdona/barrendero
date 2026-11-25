import { describe, expect, it } from 'vitest';
import type { ScanEvent, ScanProgress } from '#lib/ipc/types.ts';
import { percentAnnouncement, phaseAnnouncement } from './announce.ts';
import { displayPath, truncateMiddle } from './paths.ts';
import {
	MAX_UNREADABLE_PATHS,
	initialView,
	percent,
	reduce,
	rejected,
	requestStop,
	walkedText,
	type ScanView
} from './progress.ts';
import { CALCULATING, filesPerSecond, formatRemaining, remainingText } from './rate.ts';

const GB = 1e9;
const NBSP = ' ';

function progress(fields: Partial<ScanProgress>): ScanEvent {
	return {
		kind: 'progress',
		bytes: 0,
		files: 0,
		dirs: 0,
		currentPath: '/',
		elapsedMs: 0,
		largest: [],
		newUnreadable: [],
		unreadable: 0,
		...fields
	};
}

function started(usedBytes = 782 * GB): ScanView {
	return reduce(initialView(), { kind: 'started', scanId: 7, root: '/', usedBytes });
}

describe('progress over the used space', () => {
	it('shows 62 % and the walked text with 485 of 782 GB', () => {
		const view = reduce(started(), progress({ bytes: 485 * GB, elapsedMs: 21_000 }));
		expect(percent(view)).toBe(62);
		expect(walkedText(view)).toBe(
			`485${NBSP}GB recorridos de los 782${NBSP}GB que el sistema reporta como usados`
		);
	});

	it('stays at 99 % until the final message, then 100 %', () => {
		let view = reduce(started(100 * GB), progress({ bytes: 120 * GB, elapsedMs: 9000 }));
		expect(percent(view)).toBe(99);
		view = reduce(view, {
			kind: 'finished',
			complete: true,
			bytes: 120 * GB,
			files: 1,
			dirs: 1,
			unreadable: 0,
			elapsedMs: 9500
		});
		expect(view.phase).toBe('finished');
		expect(percent(view)).toBe(100);
	});

	it('starts at 0 % with the counters at zero and no estimate', () => {
		const view = started();
		expect(view.phase).toBe('running');
		expect(percent(view)).toBe(0);
		expect([view.files, view.dirs, view.elapsedMs]).toEqual([0, 0, 0]);
		expect(remainingText(view)).toBe(CALCULATING);
	});
});

describe('events', () => {
	it('accumulates the unreadable folders, up to the limit', () => {
		let view = started();
		view = reduce(view, progress({ newUnreadable: ['/a', '/b'], unreadable: 2 }));
		view = reduce(view, progress({ newUnreadable: ['/c'], unreadable: 3 }));
		expect(view.unreadablePaths).toEqual(['/a', '/b', '/c']);
		expect(view.unreadable).toBe(3);
		const many = Array.from({ length: 300 }, (_, i) => `/x${i}`);
		view = reduce(view, progress({ newUnreadable: many, unreadable: 303 }));
		expect(view.unreadablePaths).toHaveLength(MAX_UNREADABLE_PATHS);
	});

	it('ignores anything after the final message', () => {
		const failed = reduce(started(), { kind: 'failed', reason: 'unmounted', message: 'gone' });
		expect(failed.problem).toEqual({ reason: 'unmounted', message: 'gone' });
		expect(reduce(failed, progress({ bytes: 5 }))).toBe(failed);
	});

	it('stops: running → stopping, and stays stopping until the final message', () => {
		let view = requestStop(started());
		expect(view.phase).toBe('stopping');
		view = reduce(view, progress({ bytes: 10 }));
		expect(view.phase).toBe('stopping');
		expect(
			requestStop(reduce(view, { kind: 'failed', reason: 'unreadable', message: '' })).phase
		).toBe('failed');
	});

	it('a rejected start is a failure with the message', () => {
		const view = rejected(initialView(), 'Ya hay un análisis en curso');
		expect(view.phase).toBe('failed');
		expect(view.problem).toEqual({ reason: 'rejected', message: 'Ya hay un análisis en curso' });
	});
});

describe('remaining time', () => {
	it('estimates «Quedan unos 15 s» with 300 GB left at 20 GB/s', () => {
		let view = started(782 * GB);
		view = reduce(view, progress({ bytes: 382 * GB, elapsedMs: 15_000 }));
		view = reduce(view, progress({ bytes: 482 * GB, elapsedMs: 20_000 }));
		expect(remainingText(view)).toBe('Quedan unos 15 s');
	});

	it('says «Calculando…» in the first 3 s, without speed and at 99 %', () => {
		let view = reduce(started(), progress({ bytes: 10 * GB, elapsedMs: 2000 }));
		expect(remainingText(view)).toBe(CALCULATING);
		view = reduce(started(), progress({ bytes: 0, elapsedMs: 5000 }));
		expect(remainingText(view)).toBe(CALCULATING);
		view = reduce(started(100 * GB), progress({ bytes: 50 * GB, elapsedMs: 4000 }));
		view = reduce(view, progress({ bytes: 99.5 * GB, elapsedMs: 8000 }));
		expect(remainingText(view)).toBe(CALCULATING);
	});

	it('rounds to 5 s, minutes and hours', () => {
		expect(formatRemaining(13)).toBe('15 s');
		expect(formatRemaining(1)).toBe('5 s');
		expect(formatRemaining(58)).toBe('1 min');
		expect(formatRemaining(185)).toBe('3 min');
		expect(formatRemaining(4800)).toBe('1 h 20 min');
	});

	it('the speed only looks at the last 5 s', () => {
		let view = started();
		view = reduce(view, progress({ files: 1_000_000, elapsedMs: 1000 }));
		view = reduce(view, progress({ files: 1_000_000, elapsedMs: 7000 }));
		view = reduce(view, progress({ files: 1_610_000, elapsedMs: 17_000 }));
		expect(filesPerSecond(view.samples)).toBeCloseTo(61_000, -2);
	});
});

describe('paths', () => {
	it('abbreviates the home folder on macOS', () => {
		expect(displayPath('/Users/jomalopez/Library/Developer', '/Users/jomalopez')).toBe(
			'~/Library/Developer'
		);
		expect(displayPath('/Users/jomalopez', '/Users/jomalopez/')).toBe('~');
		expect(displayPath('/Users/jomalopezz/x', '/Users/jomalopez')).toBe('/Users/jomalopezz/x');
		expect(displayPath('/System/Library', '/Users/jomalopez')).toBe('/System/Library');
		expect(displayPath('/System/Library', null)).toBe('/System/Library');
	});

	it('shows Windows paths as they are', () => {
		expect(displayPath('C:\\Users\\jomalopez\\AppData\\Local', 'C:\\Users\\jomalopez')).toBe(
			'C:\\Users\\jomalopez\\AppData\\Local'
		);
	});

	it('cuts long paths in the middle, keeping the start and the last folder', () => {
		const path =
			'/Users/jomalopez/Library/Developer/CoreSimulator/Devices/4F1C2B7E-93A0-4D5C-8E61-0B2F7A9C1D34/data/Containers';
		const short = truncateMiddle(path, 80);
		expect([...short].length).toBeLessThanOrEqual(80);
		expect(short.startsWith('/Users/jomalopez/Library/Developer')).toBe(true);
		expect(short.endsWith('…/data/Containers')).toBe(true);
		expect(truncateMiddle('/a/b', 80)).toBe('/a/b');

		const win = truncateMiddle(
			'C:\\Users\\jomalopez\\AppData\\Local\\Packages\\Microsoft.WindowsTerminal_8wekyb3d8bbwe\\LocalCache',
			60
		);
		expect(win.startsWith('C:\\Users')).toBe(true);
		expect(win.endsWith('…\\LocalCache')).toBe(true);
		expect([...win].length).toBeLessThanOrEqual(60);

		const longLast = truncateMiddle(`/a/${'x'.repeat(100)}`, 20);
		expect([...longLast].length).toBe(20);
		expect(longLast.startsWith('…')).toBe(true);
	});
});

describe('announcements', () => {
	it('announces only the tens crossed, from 0 to 35 %', () => {
		const said: string[] = [];
		let previous = 0;
		for (const next of [0, 3, 9, 10, 14, 20, 26, 31, 35]) {
			const text = percentAnnouncement(previous, next);
			if (text) said.push(text);
			previous = next;
		}
		expect(said).toEqual(['10 %', '20 %', '30 %']);
		expect(percentAnnouncement(5, 35)).toBe('30 %');
		expect(percentAnnouncement(95, 100)).toBeNull();
	});

	it('announces the changes of phase', () => {
		expect(phaseAnnouncement('running', 'Macintosh HD')).toBe('Analizando Macintosh HD');
		expect(phaseAnnouncement('stopping', 'x')).toBe('Cancelando el análisis');
		expect(phaseAnnouncement('finished', 'x')).toBe('Análisis completado');
		expect(phaseAnnouncement('finished', 'x', false)).toBe('Análisis detenido');
		expect(phaseAnnouncement('starting', 'x')).toBeNull();
	});
});
