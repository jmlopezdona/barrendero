// The Trash of the drive in the Explorer (add-empty-trash, D6): how much of the drive bar is «En
// Papelera», when «Vaciar Papelera…» is offered, what the confirmation lists and what to say
// after emptying. Pure, tested in trash.test.ts; `Explorer` (state.svelte.ts) calls the backend
// and the screen only draws it.

import type { Messages } from '#lib/i18n/messages/es.ts';
import { formatCount } from '#lib/format/number.ts';
import { formatBytes } from '#lib/format/size.ts';
import type {
	DeleteFailure,
	EmptyTrashError,
	EmptyTrashReport,
	Language,
	TrashInfo
} from '#lib/ipc/types.ts';

type Texts = Messages['explore']['deletion'];

/**
 * Bytes of the «En Papelera» segment: the whole Trash of the drive when the backend knows it;
 * otherwise (no access, or not read yet) what Barrendero moved, as the tree summary says.
 */
export function trashShown(info: TrashInfo | undefined, movedBySummary: number): number {
	if (info?.state.status === 'available') return info.state.totalBytes;
	return info ? info.movedBytes : movedBySummary;
}

/** Whether «Vaciar Papelera…» is offered: there is something in it, or it cannot be read. */
export function canEmpty(info: TrashInfo | undefined): boolean {
	if (!info) return false;
	if (info.state.status === 'noAccess') return true;
	return info.state.status === 'available' && info.state.totalBytes > 0;
}

/** What the confirmation lists: what Barrendero moved and, when known, the rest and the total. */
export type EmptyRows =
	| { access: true; moved: number; already: number; total: number }
	| { access: false; moved: number };

export function emptyRows(info: TrashInfo): EmptyRows {
	if (info.state.status !== 'available') return { access: false, moved: info.movedBytes };
	const total = info.state.totalBytes;
	const moved = Math.min(info.movedBytes, total);
	return { access: true, moved, already: total - moved, total };
}

/** Whether emptying ended with everything gone (a success notice) or with something left. */
export function afterEmpty(report: EmptyTrashReport): 'done' | 'partial' {
	return report.remainingBytes > 0 || report.errorCount > 0 ? 'partial' : 'done';
}

/** The `EmptyTrashError` of a rejection, or `failed` if it is something else (a bug). */
export function emptyRejectionOf(error: unknown): EmptyTrashError {
	if (typeof error === 'object' && error !== null && 'code' in error) {
		return error as EmptyTrashError;
	}
	return { code: 'failed', detail: String(error) };
}

function reasonText(texts: Texts, reason: DeleteFailure, trash: string): string {
	return reason.code === 'noTrash' ? texts.reasons.noTrash(trash) : texts.reasons[reason.code];
}

/** The last part of a path, whatever its separators. */
function baseName(path: string): string {
	const parts = path.split(/[\\/]/).filter(Boolean);
	return parts.at(-1) ?? path;
}

/** The error notice when something stayed in the Trash: freed, left, and the first items. */
export function emptyPartialNotice(
	report: EmptyTrashReport,
	texts: Texts,
	trash: string,
	language: Language
): { title: string; detail: string } {
	const items = report.errors.map((error) =>
		texts.emptyPartialItem(baseName(error.path), reasonText(texts, error.reason, trash))
	);
	const more = report.errorCount - report.errors.length;
	const parts = [
		texts.emptyPartialLeft(formatBytes(report.remainingBytes, language), trash),
		...items,
		...(more > 0 ? [texts.emptyPartialMore(formatCount(more, language))] : [])
	];
	return {
		title: texts.emptyPartialTitle(trash, formatBytes(report.freedBytes, language)),
		detail: parts.join(' ')
	};
}

/** The error notice when the backend refused to empty the Trash. */
export function emptyRejectionNotice(
	error: EmptyTrashError,
	texts: Texts,
	trash: string
): { title: string; detail: string } {
	return { title: texts.emptyRejectedTitle(trash), detail: texts.emptyRejected[error.code](trash) };
}
