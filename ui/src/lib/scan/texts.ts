// Texts of the Analizando screen that depend on the OS or on a count (add-scan-progress), in the
// language of `t` (add-i18n-foundation, D3). Pure.

import { formatCount } from '#lib/format/number.ts';
import type { Messages } from '#lib/i18n/messages/es.ts';
import type { Language } from '#lib/ipc/types.ts';
import type { ScanProblem } from './progress.ts';

/** «37 carpetas sin permiso de lectura», «1 carpeta sin permiso de lectura». */
export function unreadableTitle(t: Messages, language: Language, count: number): string {
	return t.scan.unreadableTitle(count, formatCount(count, language));
}

export function unreadableText(t: Messages, windows: boolean): string {
	return windows ? t.scan.unreadableText.windows : t.scan.unreadableText.macos;
}

/** The notice of what is not walked (RF-SCN-5), per OS. */
export function skippedNotice(t: Messages, windows: boolean): { title: string; text: string } {
	return windows ? t.scan.skipped.windows : t.scan.skipped.macos;
}

/**
 * Title and text of the error state. `detail` is the OS's technical message, shown untranslated
 * below them (spec localization, «Errores del backend en el idioma activo»).
 */
export function problemTexts(
	t: Messages,
	problem: ScanProblem,
	drive: string
): { title: string; text: string; detail?: string } {
	switch (problem.reason) {
		case 'unmounted':
			return { title: t.scan.unmountedTitle(drive), text: t.scan.unmountedText };
		case 'rejected': {
			const { error } = problem;
			const text = t.scan.rejected[error.code];
			const title = t.scan.failedTitle(drive);
			return error.code === 'drivesUnavailable' && error.detail
				? { title, text, detail: error.detail }
				: { title, text };
		}
		default:
			return { title: t.scan.failedTitle(drive), text: t.scan.unreadableRoot };
	}
}
