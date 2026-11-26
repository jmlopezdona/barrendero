// State of the Analizando screen, built from the scan events (add-scan-progress, D6). Pure.

import { formatBytes } from '#lib/format/size.ts';
import type { Messages } from '#lib/i18n/messages/es.ts';
import type {
	Language,
	ScanEvent,
	ScanFailure,
	ScanFolder,
	StartScanError,
	UnreadableCounts,
	UnreadableFolder
} from '#lib/ipc/types.ts';

/** Most unreadable folders kept for «Ver lista» (the backend sends at most 200). */
export const MAX_UNREADABLE_PATHS = 200;

/** How far back the speed and the estimate look. */
export const RATE_WINDOW_MS = 5000;

export type ScanPhase = 'starting' | 'running' | 'stopping' | 'finished' | 'failed';

/**
 * Why the screen shows an error: a failed scan (with the technical `message`, untranslated) or
 * `startScan` rejected with a code (add-i18n-foundation, D6).
 */
export type ScanProblem =
	{ reason: ScanFailure; message: string } | { reason: 'rejected'; error: StartScanError };

const START_SCAN_CODES = new Set<string>([
	'alreadyRunning',
	'driveGone',
	'driveUnresponsive',
	'drivesUnavailable'
]);

/**
 * The `StartScanError` a rejected `startScan` carries. Anything else (an IPC failure) counts as
 * the drives being unavailable, with its text as the technical detail.
 */
export function asStartScanError(error: unknown): StartScanError {
	if (typeof error === 'object' && error !== null && 'code' in error) {
		const code = String((error as { code: unknown }).code);
		if (code === 'drivesUnavailable') {
			return { code, detail: String((error as { detail?: unknown }).detail ?? '') };
		}
		if (START_SCAN_CODES.has(code)) return { code } as StartScanError;
	}
	return {
		code: 'drivesUnavailable',
		detail: error instanceof Error ? error.message : String(error)
	};
}

/** One progress sample, for the speed and the estimate. */
export interface Sample {
	elapsedMs: number;
	bytes: number;
	files: number;
}

export interface ScanView {
	phase: ScanPhase;
	scanId: number | null;
	root: string;
	usedBytes: number;
	bytes: number;
	files: number;
	dirs: number;
	currentPath: string;
	elapsedMs: number;
	largest: ScanFolder[];
	unreadable: number;
	/** The unreadable folders with their reason, as they arrive (at most `MAX_UNREADABLE_PATHS`). */
	unreadableFolders: UnreadableFolder[];
	/** How many there are for each reason, reported by path or not (add-permissions-onboarding). */
	unreadableByReason: UnreadableCounts;
	/** Set when the phase is `finished`. */
	complete: boolean;
	problem: ScanProblem | null;
	/** Samples of the last `RATE_WINDOW_MS` (plus the one just before), oldest first. */
	samples: Sample[];
}

export function initialView(root = '', usedBytes = 0): ScanView {
	return {
		phase: 'starting',
		scanId: null,
		root,
		usedBytes,
		bytes: 0,
		files: 0,
		dirs: 0,
		currentPath: root,
		elapsedMs: 0,
		largest: [],
		unreadable: 0,
		unreadableFolders: [],
		unreadableByReason: { restricted: 0, denied: 0, other: 0 },
		complete: false,
		problem: null,
		samples: [{ elapsedMs: 0, bytes: 0, files: 0 }]
	};
}

function addSample(samples: Sample[], sample: Sample): Sample[] {
	const next = [...samples, sample];
	// Keep one sample older than the window, so the window is always fully covered.
	while (next.length > 2 && sample.elapsedMs - next[1].elapsedMs >= RATE_WINDOW_MS) {
		next.shift();
	}
	return next;
}

/** Applies one scan event. Events after the final one are ignored. */
export function reduce(view: ScanView, event: ScanEvent): ScanView {
	if (view.phase === 'finished' || view.phase === 'failed') return view;
	switch (event.kind) {
		case 'started':
			return {
				...view,
				phase: view.phase === 'stopping' ? 'stopping' : 'running',
				scanId: event.scanId,
				root: event.root,
				usedBytes: event.usedBytes,
				currentPath: event.root
			};
		case 'progress':
			return {
				...view,
				phase: view.phase === 'starting' ? 'running' : view.phase,
				bytes: event.bytes,
				files: event.files,
				dirs: event.dirs,
				currentPath: event.currentPath,
				elapsedMs: event.elapsedMs,
				largest: event.largest,
				unreadable: event.unreadable,
				unreadableFolders: [...view.unreadableFolders, ...event.newUnreadable].slice(
					0,
					MAX_UNREADABLE_PATHS
				),
				unreadableByReason: event.unreadableByReason,
				samples: addSample(view.samples, {
					elapsedMs: event.elapsedMs,
					bytes: event.bytes,
					files: event.files
				})
			};
		case 'finished':
			return {
				...view,
				phase: 'finished',
				complete: event.complete,
				bytes: event.bytes,
				files: event.files,
				dirs: event.dirs,
				unreadable: event.unreadable,
				unreadableByReason: event.unreadableByReason,
				elapsedMs: event.elapsedMs
			};
		case 'failed':
			return {
				...view,
				phase: 'failed',
				problem: { reason: event.reason, message: event.message }
			};
	}
}

/** The user asked to stop («Cancelar» or «Explorar resultados parciales»). */
export function requestStop(view: ScanView): ScanView {
	return view.phase === 'starting' || view.phase === 'running'
		? { ...view, phase: 'stopping' }
		: view;
}

/** `startScan` was rejected: the scan never started. */
export function rejected(view: ScanView, error: StartScanError): ScanView {
	return { ...view, phase: 'failed', problem: { reason: 'rejected', error } };
}

/**
 * Whole percentage of the used space walked: at most 99 until the scan finishes, then 100
 * (the used space includes what is not scanned, such as the other APFS volumes).
 */
export function percent(view: ScanView): number {
	if (view.phase === 'finished') return 100;
	if (view.usedBytes <= 0) return 0;
	return Math.min(99, Math.floor((view.bytes / view.usedBytes) * 100));
}

/** «485 GB recorridos de los 782 GB que el sistema reporta como usados». */
export function walkedText(t: Messages, language: Language, view: ScanView): string {
	return t.scan.walked(formatBytes(view.bytes, language), formatBytes(view.usedBytes, language));
}
