// What the Analizando screen tells screen readers (add-scan-progress, D10), in the language of
// `t` (add-i18n-foundation, D3). Pure. Only the tens of the percentage and the changes of phase:
// the live list and the current path change too often to be announced.

import { formatPercent } from '#lib/format/size.ts';
import type { Messages } from '#lib/i18n/messages/es.ts';
import type { Language } from '#lib/ipc/types.ts';
import type { ScanPhase } from './progress.ts';

/** «30 %» («30%» in English) when the percentage enters a new ten (10…90); otherwise `null`. */
export function percentAnnouncement(
	language: Language,
	previous: number,
	next: number
): string | null {
	const tens = Math.floor(next / 10);
	if (tens <= Math.floor(previous / 10) || tens < 1 || tens > 9) return null;
	return formatPercent(tens / 10, language);
}

/** The announcement for entering `phase`, or `null` if it has none. */
export function phaseAnnouncement(
	t: Messages,
	phase: ScanPhase,
	drive: string,
	complete = true
): string | null {
	switch (phase) {
		case 'running':
			return t.scan.scanning(drive);
		case 'stopping':
			return t.scan.announce.stopping;
		case 'finished':
			return complete ? t.scan.announce.complete : t.scan.announce.stopped;
		case 'failed':
			return t.scan.announce.failed;
		default:
			return null;
	}
}
