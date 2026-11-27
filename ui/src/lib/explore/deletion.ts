// The deletion flow of the Explorer (add-deletion-dialog, D1): the steps of the dialog and what
// to do with a report. Pure, tested in deletion.test.ts; `Explorer` (state.svelte.ts) calls the
// backend and moves between the steps, and the screen only draws them.

import type { Cart } from './cart.ts';
import type { Messages } from '#lib/i18n/messages/es.ts';
import { formatCount } from '#lib/format/number.ts';
import { formatBytes } from '#lib/format/size.ts';
import type {
	DeletedItem,
	DeleteError,
	DeleteFailure,
	DeleteMode,
	DeleteProgress,
	DeleteReport,
	FolderChildren,
	Language,
	NodeId,
	UndoError,
	UndoReport,
	View
} from '#lib/ipc/types.ts';
import type { Selection } from './state.svelte.ts';
import type { ConfirmRow } from '#lib/suggest/suggest.ts';

/**
 * A marked item as the confirmation lists it, with the path the backend gave. The nodes of a
 * suggestion (add-suggestions-screen, D3) are not asked for one by one: they go without name,
 * path or bytes, and the confirmation shows `rows`, one per suggestion.
 */
export type ConfirmItem = { id: NodeId; name: string; path: string; bytes: number };

/** Why nothing was deleted: the backend's code, or `failed` for anything unexpected. */
export type Rejection = DeleteError;

/**
 * The steps of the dialog. `rows`, when there are, is what the confirmation lists instead of the
 * items: one row per suggestion (add-suggestions-screen, D3).
 */
export type DeletionState =
	| { step: 'closed' }
	| { step: 'confirm'; items: ConfirmItem[]; mode: DeleteMode; rows?: ConfirmRow[] }
	| {
			step: 'deleting';
			items: ConfirmItem[];
			mode: DeleteMode;
			progress: DeleteProgress;
			rows?: ConfirmRow[];
	  }
	| {
			step: 'result';
			report: DeleteReport;
			items: ConfirmItem[];
			offer: ConfirmItem[];
			rows?: ConfirmRow[];
	  }
	| { step: 'rejected'; error: Rejection; items: ConfirmItem[]; rows?: ConfirmRow[] };

/** The bytes the confirmation adds up: those of the rows if there are, else those of the items. */
export function confirmBytes(items: readonly ConfirmItem[], rows?: readonly ConfirmRow[]): number {
	return (rows ?? items).reduce((sum, i) => sum + i.bytes, 0);
}

export const CLOSED: DeletionState = { step: 'closed' };

const ERROR_CODES = new Set<string>([
	'scanNotOpen',
	'alreadyDeleting',
	'empty',
	'noSuchNode',
	'protected',
	'unreadableName',
	'failed'
]);

/** The `DeleteError` a rejected `deleteNodes` carries, or `failed` with what was thrown. */
export function rejectionOf(error: unknown): Rejection {
	const code = (error as { code?: unknown } | null)?.code;
	if (typeof code === 'string' && ERROR_CODES.has(code)) return error as DeleteError;
	return { code: 'failed', detail: error instanceof Error ? error.message : String(error) };
}

/** Whether every item was deleted (or was already gone): then the dialog closes with a toast. */
export function afterReport(report: DeleteReport): 'done' | 'result' {
	return report.items.every(
		({ outcome }) => outcome.status === 'deleted' || outcome.status === 'gone'
	)
		? 'done'
		: 'result';
}

/** The items that failed for lack of a Trash, to offer deleting them for good (RF-DEL-3). */
export function noTrashOffer(report: DeleteReport, items: readonly ConfirmItem[]): ConfirmItem[] {
	if (report.mode !== 'trash') return [];
	const failed = new Set(
		report.items
			.filter(({ outcome }) => outcome.status === 'failed' && outcome.reason.code === 'noTrash')
			.map((item) => item.node)
	);
	return items.filter((item) => failed.has(item.id));
}

/**
 * Only what was not deleted at all stays marked, to try again (D4). A mark inside something
 * deleted whole is gone too: that happens when a suggestion holds a marked folder
 * (add-suggestions-screen, D4).
 */
export function remainingCart(cart: Cart, report: DeleteReport): Cart {
	const done = new Set(
		report.items.filter(({ outcome }) => outcome.status !== 'failed').map((item) => item.node)
	);
	const removed = removedIds(report);
	return {
		marks: cart.marks.filter((m) => !done.has(m.id) && !m.chain.some((id) => removed.has(id)))
	};
}

/** The nodes taken out of the tree (deleted whole or gone). */
export function removedIds(report: DeleteReport): Set<NodeId> {
	return new Set(
		report.items
			.filter(({ outcome }) => outcome.status === 'deleted' || outcome.status === 'gone')
			.map((item) => item.node)
	);
}

/** The nodes whose contents were replaced by a new scan of what was left (partial). */
function partialIds(report: DeleteReport): Set<NodeId> {
	return new Set(
		report.items.filter(({ outcome }) => outcome.status === 'partial').map((item) => item.node)
	);
}

/**
 * The focus after a deletion (RF-DEL-5): the closest ancestor of the focus that still exists. A
 * node taken out makes its parent the focus; a partly deleted one keeps its id but its contents
 * are new, so a focus inside it goes to it.
 */
export function jumpTarget(view: View, report: DeleteReport): NodeId {
	const removed = removedIds(report);
	const partial = partialIds(report);
	const chain = view.ancestors.map((a) => a.id);
	for (let i = 0; i < chain.length; i++) {
		if (removed.has(chain[i])) return chain[Math.max(i - 1, 0)];
		if (partial.has(chain[i]) && i < chain.length - 1) return chain[i];
	}
	return view.focus;
}

/**
 * The selection after the new view and children arrive: the same one if it is still there and
 * the focus did not move, the focus otherwise.
 */
export function keptSelection(
	before: Selection,
	focusBefore: NodeId,
	view: View,
	children: FolderChildren | undefined
): Selection {
	const focus: Selection = { node: view.focus };
	if (view.focus !== focusBefore) return focus;
	if ('otherOf' in before) return before.otherOf === view.focus ? before : focus;
	const inView = view.nodes.some((n) => n.id === before.node);
	const inList = children?.items.some((c) => c.id === before.node) ?? false;
	return inView || inList ? before : focus;
}

/** One row of the result (`DeleteResult`), already formatted. */
export type ResultRow = {
	id: NodeId;
	status: 'deleted' | 'partial' | 'failed';
	statusLabel: string;
	name: string;
	size: string;
	detail: string;
	/** A system message to show as it comes, in monospace. */
	systemDetail?: string;
	errors: { path: string; reason: string }[];
	more?: string;
};

type Texts = Messages['explore']['deletion'];

function reasonText(texts: Texts, reason: DeleteFailure, trash: string): string {
	return reason.code === 'noTrash' ? texts.reasons.noTrash(trash) : texts.reasons[reason.code];
}

/** The rows of the result, in the order the items were asked. */
export function resultRows(
	report: DeleteReport,
	items: readonly ConfirmItem[],
	texts: Texts,
	trash: string,
	language: Language
): ResultRow[] {
	const toTrash = report.mode === 'trash';
	const bytesOf = new Map(items.map((i) => [i.id, i.bytes]));
	const size = (n: number) => formatBytes(n, language);
	return report.items.map((item: DeletedItem): ResultRow => {
		const base = { id: item.node, name: item.name, errors: [] };
		const { outcome } = item;
		switch (outcome.status) {
			case 'deleted':
				return {
					...base,
					status: 'deleted',
					statusLabel: texts.status.deleted,
					size: size(outcome.bytes),
					detail: texts.deleted(toTrash ? trash : undefined)
				};
			case 'gone':
				return {
					...base,
					status: 'deleted',
					statusLabel: texts.status.deleted,
					size: size(outcome.bytes),
					detail: texts.gone
				};
			case 'partial': {
				const hidden = outcome.errorCount - outcome.errors.length;
				return {
					...base,
					status: 'partial',
					statusLabel: texts.status.partial,
					size: size(outcome.freedBytes + outcome.remainingBytes),
					detail: texts.partial(size(outcome.freedBytes), size(outcome.remainingBytes)),
					errors: outcome.errors.map((e) => ({
						path: e.path,
						reason: reasonText(texts, e.reason, trash)
					})),
					more: hidden > 0 ? texts.more(formatCount(hidden, language)) : undefined
				};
			}
			case 'failed':
				return {
					...base,
					status: 'failed',
					statusLabel: texts.status.failed,
					size: size(bytesOf.get(item.node) ?? 0),
					detail: texts.failed(toTrash, reasonText(texts, outcome.reason, trash)),
					systemDetail: outcome.reason.code === 'failed' ? outcome.reason.detail : undefined
				};
		}
	});
}

/**
 * The result of a deletion of suggestions (add-suggestions-screen, D3): the items with problems
 * one by one and, in one row, the rest that was deleted whole, so that hundreds of nodes of a
 * suggestion do not make hundreds of equal rows.
 */
export function summarizedRows(
	report: DeleteReport,
	rows: readonly ResultRow[],
	restName: (n: number, count: string) => string,
	language: Language
): ResultRow[] {
	const deleted = rows.filter((r) => r.status === 'deleted');
	if (deleted.length < 2) return [...rows];
	const bytes = report.items.reduce(
		(sum, { outcome }) =>
			outcome.status === 'deleted' || outcome.status === 'gone' ? sum + outcome.bytes : sum,
		0
	);
	const rest: ResultRow = {
		id: -1,
		status: 'deleted',
		statusLabel: deleted[0].statusLabel,
		name: restName(deleted.length, formatCount(deleted.length, language)),
		size: formatBytes(bytes, language),
		detail: deleted[0].detail,
		errors: []
	};
	return [...rows.filter((r) => r.status !== 'deleted'), rest];
}

/** The summary above the rows: what was freed or moved, and how many items had problems. */
export function resultSummary(
	report: DeleteReport,
	texts: Texts,
	trash: string,
	language: Language
): string {
	const size = formatBytes(report.freedBytes, language);
	const first = report.mode === 'trash' ? texts.moved(size, trash) : texts.freed(size);
	const count = (status: string) => report.items.filter((i) => i.outcome.status === status).length;
	const partial = count('partial');
	const failed = count('failed');
	const parts: string[] = [];
	if (partial) parts.push(texts.partialCount(partial, formatCount(partial, language)));
	if (failed) {
		parts.push(texts.failedCount(failed, formatCount(failed, language), report.mode === 'trash'));
	}
	return parts.length ? `${first} ${texts.and(parts)}` : first;
}

/** Why nothing was deleted, with the name of the node the backend pointed at. */
export function rejectionText(
	error: Rejection,
	items: readonly ConfirmItem[],
	texts: Texts
): string {
	const nameOf = (node: NodeId) => items.find((i) => i.id === node)?.name ?? '';
	switch (error.code) {
		case 'protected':
		case 'noSuchNode':
		case 'unreadableName':
			return texts.rejected[error.code](nameOf(error.node));
		default:
			return texts.rejected[error.code];
	}
}

// Undoing a deletion to the Trash (add-undo-delete, D6).

/**
 * Whether the notice after a deletion offers «Deshacer»: a deletion to the Trash without
 * problems that the backend can undo.
 */
export function canUndo(report: DeleteReport): boolean {
	return report.mode === 'trash' && afterReport(report) === 'done' && report.undoId !== null;
}

/** Whether everything came back (`done`) or something stayed in the Trash (`failed`). */
export function afterUndo(report: UndoReport): 'done' | 'failed' {
	return report.items.every(({ outcome }) => outcome.status === 'restored') ? 'done' : 'failed';
}

const UNDO_ERROR_CODES = new Set<string>([
	'scanNotOpen',
	'alreadyDeleting',
	'nothingToUndo',
	'failed'
]);

/** The `UndoError` a rejected `undoDelete` carries, or `failed` with what was thrown. */
export function undoRejectionOf(error: unknown): UndoError {
	const code = (error as { code?: unknown } | null)?.code;
	if (typeof code === 'string' && UNDO_ERROR_CODES.has(code)) return error as UndoError;
	return { code: 'failed', detail: error instanceof Error ? error.message : String(error) };
}

/** The error notice after undoing with items that stayed in the Trash: a title and one line each. */
export function undoFailureNotice(
	report: UndoReport,
	texts: Texts,
	trash: string,
	language: Language
): { title: string; detail: string } {
	const failed = report.items.flatMap((item) =>
		item.outcome.status === 'failed'
			? [texts.undoFailedItem(item.name, texts.undoReasons[item.outcome.reason.code](trash))]
			: []
	);
	return {
		title: texts.undoFailedTitle(failed.length, formatCount(failed.length, language)),
		detail: failed.join(' ')
	};
}

/** The error notice when the backend refused to undo. */
export function undoRejectionNotice(
	error: UndoError,
	texts: Texts,
	trash: string
): { title: string; detail: string } {
	return { title: texts.undoRejectedTitle, detail: texts.undoRejected[error.code](trash) };
}
