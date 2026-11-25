import { describe, expect, it } from 'vitest';
import { en } from '#lib/i18n/messages/en.ts';
import { es } from '#lib/i18n/messages/es.ts';
import type { ScanEvent, ScanProgress } from '#lib/ipc/types.ts';
import * as announcements from './announce.ts';
import { displayPath, truncateMiddle } from './paths.ts';
import {
	MAX_UNREADABLE_PATHS,
	initialView,
	percent,
	reduce,
	asStartScanError,
	rejected,
	requestStop,
	walkedText as walkedIn,
	type ScanView
} from './progress.ts';
import { filesPerSecond, formatRemaining, remainingText as remainingIn } from './rate.ts';
import { problemTexts, skippedNotice, unreadableText, unreadableTitle } from './texts.ts';

const CALCULATING = es.scan.calculating;
const walkedText = (view: ScanView) => walkedIn(es, 'es', view);
const remainingText = (view: ScanView) => remainingIn(es, view);
const percentAnnouncement = (previous: number, next: number) =>
	announcements.percentAnnouncement('es', previous, next);
const phaseAnnouncement = (
	...args: [Parameters<typeof announcements.phaseAnnouncement>[1], string, boolean?]
) => announcements.phaseAnnouncement(es, ...args);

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

	it('a rejected start is a failure with the code', () => {
		const view = rejected(initialView(), { code: 'alreadyRunning' });
		expect(view.phase).toBe('failed');
		expect(view.problem).toEqual({ reason: 'rejected', error: { code: 'alreadyRunning' } });
	});

	it('reads the code of a rejection, and anything else as drives unavailable', () => {
		expect(asStartScanError({ code: 'driveGone' })).toEqual({ code: 'driveGone' });
		expect(asStartScanError({ code: 'drivesUnavailable', detail: 'os error 5' })).toEqual({
			code: 'drivesUnavailable',
			detail: 'os error 5'
		});
		expect(asStartScanError(new Error('IPC down'))).toEqual({
			code: 'drivesUnavailable',
			detail: 'IPC down'
		});
		expect(asStartScanError({ code: 'other' })).toEqual({
			code: 'drivesUnavailable',
			detail: '[object Object]'
		});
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
		expect(said).toEqual([`10${NBSP}%`, `20${NBSP}%`, `30${NBSP}%`]);
		expect(percentAnnouncement(5, 35)).toBe(`30${NBSP}%`);
		expect(announcements.percentAnnouncement('en', 5, 35)).toBe('30%');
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

describe('texts in both languages (spec localization)', () => {
	it('walked text and estimate in English', () => {
		const view = reduce(started(), progress({ bytes: 485 * GB, elapsedMs: 21_000 }));
		expect(walkedIn(en, 'en', view)).toBe(
			`485${NBSP}GB scanned of the 782${NBSP}GB the system reports as used`
		);
		expect(remainingIn(en, initialView())).toBe('Calculating…');
		let estimate = started(782 * GB);
		estimate = reduce(estimate, progress({ bytes: 382 * GB, elapsedMs: 15_000 }));
		estimate = reduce(estimate, progress({ bytes: 482 * GB, elapsedMs: 20_000 }));
		expect(remainingIn(en, estimate)).toBe('About 15 s left');
	});

	it('counts the unreadable folders with plural and grouping', () => {
		expect(unreadableTitle(es, 'es', 1)).toBe('1 carpeta sin permiso de lectura');
		expect(unreadableTitle(es, 'es', 1047)).toBe('1.047 carpetas sin permiso de lectura');
		expect(unreadableTitle(en, 'en', 1)).toBe('1 folder without read permission');
		expect(unreadableTitle(en, 'en', 1047)).toBe('1,047 folders without read permission');
	});

	it('explains the notices per OS', () => {
		expect(unreadableText(es, false)).toContain('SIP');
		expect(unreadableText(en, true)).toBe(
			'Their size isn’t counted. They’re usually system folders or other users’ folders.'
		);
		expect(skippedNotice(en, false)).toEqual({
			title: 'Other volumes are skipped',
			text: '/Volumes and APFS firmlinks aren’t scanned twice.'
		});
		expect(skippedNotice(es, true).title).toBe('No se siguen enlaces ni otras unidades');
		expect(skippedNotice(en, true).text).toContain('symbolic links and junctions');
	});

	it('explains every rejection of startScan', () => {
		const rejection = (t: typeof es, error: Parameters<typeof rejected>[1]) =>
			problemTexts(t, { reason: 'rejected', error }, 'Macintosh HD');
		expect(rejection(es, { code: 'alreadyRunning' })).toEqual({
			title: 'No se pudo analizar «Macintosh HD»',
			text: 'Ya hay un análisis en curso.'
		});
		expect(rejection(en, { code: 'alreadyRunning' }).text).toBe('A scan is already running.');
		expect(rejection(es, { code: 'driveGone' }).text).toBe('La unidad ya no está conectada.');
		expect(rejection(en, { code: 'driveUnresponsive' }).text).toBe('The drive isn’t responding.');
		expect(rejection(en, { code: 'drivesUnavailable', detail: 'os error 5' })).toEqual({
			title: 'Couldn’t scan “Macintosh HD”',
			text: 'Couldn’t get the list of drives.',
			detail: 'os error 5'
		});
	});

	it('explains an unmounted drive and an unreadable root', () => {
		const unmounted = { reason: 'unmounted' as const, message: 'gone' };
		expect(problemTexts(es, unmounted, 'T7').title).toBe('Se ha desconectado «T7»');
		expect(problemTexts(en, unmounted, 'T7').title).toBe('“T7” was disconnected');
		const unreadable = { reason: 'unreadable' as const, message: '/ cannot be read' };
		expect(problemTexts(en, unreadable, 'T7').text).toBe('The drive’s folder can’t be read.');
	});

	it('announces in English', () => {
		expect(announcements.phaseAnnouncement(en, 'running', 'Macintosh HD')).toBe(
			'Scanning Macintosh HD'
		);
		expect(announcements.phaseAnnouncement(en, 'finished', 'x', false)).toBe('Scan stopped');
	});
});
