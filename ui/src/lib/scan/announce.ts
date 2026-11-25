// What the Analizando screen tells screen readers (add-scan-progress, D10). Pure.
// Only the tens of the percentage and the changes of phase: the live list and the current path
// change too often to be announced.

import type { ScanPhase } from './progress.ts';

/** «30 %» when the percentage enters a new ten (10…90); otherwise `null`. */
export function percentAnnouncement(previous: number, next: number): string | null {
	const tens = Math.floor(next / 10);
	if (tens <= Math.floor(previous / 10) || tens < 1 || tens > 9) return null;
	return `${tens * 10} %`;
}

/** The announcement for entering `phase`, or `null` if it has none. */
export function phaseAnnouncement(phase: ScanPhase, drive: string, complete = true): string | null {
	switch (phase) {
		case 'running':
			return `Analizando ${drive}`;
		case 'stopping':
			return 'Cancelando el análisis';
		case 'finished':
			return complete ? 'Análisis completado' : 'Análisis detenido';
		case 'failed':
			return 'El análisis no se ha podido completar';
		default:
			return null;
	}
}
