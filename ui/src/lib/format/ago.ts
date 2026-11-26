// «Analizado hace 2 días»: the age of a scan, for the drive cards and the Explorer's header
// (add-scan-cache). Pure; the texts come from the dictionary of the active language.

import type { Messages } from '#lib/i18n/messages/es.ts';

/** «Analizado hace 2 min» / «Scanned 2 min ago». */
export function scannedAgo(t: Messages, elapsedMs: number): string {
	const minutes = Math.floor(Math.max(elapsedMs, 0) / 60_000);
	if (minutes < 1) return t.explore.scannedAgo.now;
	if (minutes < 60) return t.explore.scannedAgo.minutes(minutes);
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return t.explore.scannedAgo.hours(hours);
	return t.explore.scannedAgo.days(Math.floor(hours / 24));
}
