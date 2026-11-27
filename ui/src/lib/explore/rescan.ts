// Scanning one folder again and the drift of the scan in the Explorer (add-folder-rescan, D5):
// what the screen shows and what changes in the cart, the focus and the selection. Pure, tested
// in rescan.test.ts; the texts come as a dictionary.

import type { Messages } from '#lib/i18n/messages/es.ts';
import { formatBytes } from '#lib/format/size.ts';
import type {
	Language,
	NodeId,
	RescanError,
	RescanReport,
	ScanDrift,
	View
} from '#lib/ipc/types.ts';
import { chainOfBlock, type Cart, type Mark } from './cart.ts';
import { blockOf, type Selection } from './state.svelte.ts';

type Texts = Messages['explore']['folderRescan'];

/** What the screen tells when a rescan ends: a toast with its variant. */
export type RescanNotice = {
	variant: 'success' | 'info' | 'error';
	title: string;
	detail?: string;
};

/** The toast after scanning folder `name` again: its size before and now, or that it was gone. */
export function rescanNotice(
	report: RescanReport,
	name: string,
	texts: Texts,
	language: Language
): RescanNotice {
	if (report.gone) return { variant: 'info', title: texts.gone(name), detail: texts.goneText };
	return {
		variant: 'success',
		title: texts.updated(name),
		detail: texts.beforeAfter(
			formatBytes(report.beforeBytes, language),
			formatBytes(report.afterBytes, language)
		)
	};
}

/** The error toast of a rescan that was refused or failed; `undefined` if it was cancelled. */
export function rescanErrorNotice(
	error: RescanError,
	name: string,
	texts: Texts
): RescanNotice | undefined {
	switch (error.code) {
		case 'cancelled':
		case 'scanNotOpen':
			return undefined;
		case 'busy':
			return { variant: 'error', title: texts.errors.busy, detail: texts.errors.busyText };
		case 'notAFolder':
			return {
				variant: 'error',
				title: texts.errors.notAFolder,
				detail: texts.errors.notAFolderText(name)
			};
		case 'noSuchNode':
			return { variant: 'error', title: texts.errors.failed };
		case 'failed':
			return { variant: 'error', title: texts.errors.failed, detail: error.detail };
	}
}

/** A rejection of `rescanFolder` as a code; anything else is `failed`. */
export function rescanRejectionOf(error: unknown): RescanError {
	const code = (error as { code?: unknown } | null)?.code;
	if (
		code === 'scanNotOpen' ||
		code === 'noSuchNode' ||
		code === 'notAFolder' ||
		code === 'busy' ||
		code === 'cancelled'
	) {
		return { code };
	}
	const detail = (error as { detail?: unknown } | null)?.detail;
	return { code: 'failed', detail: typeof detail === 'string' ? detail : String(error) };
}

/**
 * The cart after scanning `folder` again: the marks inside it leave, because their nodes are no
 * longer in the tree; the mark of the folder itself stays, unless the folder is gone. The marks
 * taken out are returned too, to tell the screen reader.
 */
export function prunedCart(
	cart: Cart,
	folder: NodeId,
	gone: boolean
): { cart: Cart; removed: Mark[] } {
	const removed = cart.marks.filter((m) => m.chain.includes(folder) || (gone && m.id === folder));
	if (removed.length === 0) return { cart, removed };
	return { cart: { marks: cart.marks.filter((m) => !removed.includes(m)) }, removed };
}

/**
 * The focus after scanning `folder` again: if the focus was inside it, the folder itself (its old
 * contents are gone); if the folder is gone and the focus was it or inside it, its parent.
 * Otherwise the focus stays.
 */
export function focusAfterRescan(view: View, folder: NodeId, gone: boolean): NodeId {
	const chain = view.ancestors.map((a) => a.id);
	const at = chain.indexOf(folder);
	if (at === -1) return view.focus;
	if (gone) return chain[Math.max(at - 1, 0)];
	return folder;
}

/**
 * The selection to keep after scanning `folder` again: the folder if the selection was inside it
 * (or its parent if it is gone); `undefined` to keep the usual rule (`keptSelection`).
 */
export function selectionAfterRescan(
	view: View,
	selection: Selection,
	folder: NodeId,
	gone: boolean
): Selection | undefined {
	const index = blockOf(view, selection);
	const focusChain = view.ancestors.map((a) => a.id);
	// From the root to the selected node; for «Otros ficheros», to the folder that holds them.
	let path: NodeId[];
	if ('otherOf' in selection) {
		path = index !== undefined ? chainOfBlock(view, index) : focusChain;
	} else if (index !== undefined) {
		path = [...chainOfBlock(view, index), selection.node];
	} else {
		// A row of the list without a block: a child of the focus, or the focus itself.
		path = selection.node === view.focus ? focusChain : [...focusChain, selection.node];
	}
	const at = path.indexOf(folder);
	if (at === -1) return undefined;
	if (gone) return at > 0 ? { node: path[at - 1] } : undefined;
	// The folder itself stays selected; anything inside it was replaced.
	if ('node' in selection && at === path.length - 1) return undefined;
	return { node: folder };
}

/** What the drift banner says, or `undefined` when there is nothing to tell. */
export function driftNotice(
	drift: ScanDrift | undefined,
	texts: Messages['explore']['drift'],
	language: Language
): { title: string; text: string } | undefined {
	if (!drift || drift.state !== 'stale') return undefined;
	const size = formatBytes(Math.abs(drift.deltaBytes), language);
	return { title: texts.title, text: drift.deltaBytes >= 0 ? texts.more(size) : texts.less(size) };
}
