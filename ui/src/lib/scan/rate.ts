// Speed and remaining time of a scan, from the recent samples (add-scan-progress, D6). Pure.

import type { Messages } from '#lib/i18n/messages/es.ts';
import { percent, type Sample, type ScanView } from './progress.ts';

/** No estimate before this: the first seconds are not representative. */
export const ESTIMATE_AFTER_MS = 3000;

function window(samples: Sample[]): { first: Sample; last: Sample; seconds: number } | null {
	if (samples.length < 2) return null;
	const first = samples[0];
	const last = samples[samples.length - 1];
	const seconds = (last.elapsedMs - first.elapsedMs) / 1000;
	return seconds > 0 ? { first, last, seconds } : null;
}

/** Files per second over the recent samples (0 without enough of them). */
export function filesPerSecond(samples: Sample[]): number {
	const w = window(samples);
	return w ? Math.max(0, (w.last.files - w.first.files) / w.seconds) : 0;
}

/** Bytes per second over the recent samples (0 without enough of them). */
export function bytesPerSecond(samples: Sample[]): number {
	const w = window(samples);
	return w ? Math.max(0, (w.last.bytes - w.first.bytes) / w.seconds) : 0;
}

/** «15 s» (to 5 s), «3 min», «1 h 20 min»: the same symbols in Spanish and English. */
export function formatRemaining(seconds: number): string {
	if (seconds < 57.5) return `${Math.max(5, Math.round(seconds / 5) * 5)} s`;
	const minutes = Math.round(seconds / 60);
	if (minutes < 60) return `${minutes} min`;
	return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** «Quedan unos 15 s», or «Calculando…» when there is no reliable estimate. */
export function remainingText(t: Messages, view: ScanView): string {
	const speed = bytesPerSecond(view.samples);
	const left = view.usedBytes - view.bytes;
	if (view.elapsedMs < ESTIMATE_AFTER_MS || speed <= 0 || left <= 0 || percent(view) >= 99) {
		return t.scan.calculating;
	}
	return t.scan.remaining(formatRemaining(left / speed));
}
