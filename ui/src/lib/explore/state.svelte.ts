// State of the Explorer screen (add-icicle-explorer, D5): what is loaded from the backend, the
// focus and the selection. Everything comes from the tree the backend keeps, so it works after
// a reload in the real app. A view that arrives after another navigation was asked for, or that
// was computed from an older tree, is dropped.
//
// From add-folder-panel (D5) the focus also loads the panel's list of children, and the selection
// is a node, shared by the icicle and the list: a child too small for a block can be selected
// from the list.
//
// From add-deletion-cart (D2) it also keeps the deletion cart: what is marked lives only here,
// across focus changes, until the scan is closed.
//
// From add-deletion-dialog (D1, D5) it runs the deletion: the steps of the dialog, the report, the
// cart after it and the new views, without scanning again.
//
// From add-undo-delete (D6) it also undoes the last deletion to the Trash: the new views, without
// moving the focus, and the cart untouched.

import {
	EMPTY_CART,
	blockMarkTarget,
	chainOfChild,
	isMarked,
	remove,
	toggle,
	total,
	type Cart,
	type MarkTarget
} from './cart.ts';
import {
	CLOSED,
	afterReport,
	jumpTarget,
	keptSelection,
	noTrashOffer,
	rejectionOf,
	remainingCart,
	undoRejectionOf,
	type ConfirmItem,
	type DeletionState
} from './deletion.ts';
import type {
	Backend,
	DeleteMode,
	DeleteReport,
	ChildEntry,
	Drive,
	FolderChildren,
	NodeId,
	TreeError,
	TreeSummary,
	UndoError,
	UndoReport,
	View
} from '#lib/ipc/types.ts';

/** The icicle shows 4 levels until there is a Settings screen (RF-EXP-1). */
export const DEPTH = 4;
/** Narrowest block, as a fraction of the focus: the backend's minimum. */
export const MIN_FRACTION = 0.003;
/** Rows of the panel's list; the rest is summed in its footer (RF-EXP-4). */
export const LIST_LIMIT = 200;

/** A folder or large file, or the loose files («Otros ficheros») of folder `otherOf`. */
export type Selection = { node: NodeId } | { otherOf: NodeId };

export function sameSelection(a: Selection, b: Selection): boolean {
	return 'node' in a ? 'node' in b && a.node === b.node : 'otherOf' in b && a.otherOf === b.otherOf;
}

/** Index of the block of `selection` in the view, or `undefined` if it has none. */
export function blockOf(view: View, selection: Selection): number | undefined {
	const index = view.nodes.findIndex((node, i) => {
		if ('node' in selection) return node.id === selection.node;
		const parent = node.parent === null ? undefined : view.nodes[node.parent];
		return node.other && parent?.id === selection.otherOf && i > 0;
	});
	return index === -1 ? undefined : index;
}

/** The selection a block of the view stands for. */
export function selectionOfBlock(view: View, index: number): Selection {
	const node = view.nodes[index];
	if (node.other && node.parent !== null) {
		return { otherOf: view.nodes[node.parent].id ?? view.focus };
	}
	return { node: node.id ?? view.focus };
}

export type ExplorerError = TreeError['code'] | 'unknown';

function errorCode(error: unknown): ExplorerError {
	const code = (error as Partial<TreeError> | null)?.code;
	return typeof code === 'string' ? code : 'unknown';
}

export class Explorer {
	status = $state<'loading' | 'ready' | 'error'>('loading');
	error = $state<ExplorerError | undefined>();
	summary = $state<TreeSummary | undefined>();
	/** The scanned drive as the system lists it now; `undefined` if it is gone. */
	drive = $state<Drive | undefined>();
	view = $state<View | undefined>();
	/** The children of the focus for the panel (add-folder-panel). */
	children = $state<FolderChildren | undefined>();
	selection = $state<Selection>({ node: 0 });
	/** Index of the selected block in `view.nodes`, or `undefined` if it has no block. */
	readonly selected = $derived(this.view ? blockOf(this.view, this.selection) : undefined);
	/** Time from asking for a view to having it, for the RNF-2 measurement (a new object each time). */
	lastNavigation = $state<{ ms: number } | undefined>();
	/** What is marked for deletion (add-deletion-cart). */
	cart = $state<Cart>(EMPTY_CART);
	readonly markedBytes = $derived(total(this.cart));
	/** The step of the deletion dialog (add-deletion-dialog). */
	deletion = $state<DeletionState>(CLOSED);
	/** While the backend undoes a deletion (add-undo-delete): nothing else can be deleted. */
	undoing = $state(false);

	private request = 0;

	constructor(
		private backend: Backend,
		readonly scanId: number
	) {}

	get isRoot(): boolean {
		return !!this.view && this.view.ancestors.length <= 1;
	}

	async load(): Promise<void> {
		try {
			const [summary, drives] = await Promise.all([
				this.backend.getTreeSummary(this.scanId),
				this.backend.listDrives().catch(() => [] as Drive[])
			]);
			this.summary = summary;
			this.drive = drives.find((d) => d.mountPoint === summary.rootPath);
			await this.focus(summary.root);
			if (this.status !== 'error') this.status = 'ready';
		} catch (error) {
			this.fail(error);
		}
	}

	/** Makes `id` the focus; the selection goes to it. */
	async focus(id: NodeId): Promise<void> {
		const ticket = ++this.request;
		const started = performance.now();
		try {
			const [view, children] = await Promise.all([
				this.backend.getView(this.scanId, id, DEPTH, MIN_FRACTION),
				this.backend.getChildren(this.scanId, id, LIST_LIMIT)
			]);
			if (ticket !== this.request) return;
			const generation = this.summary?.generation ?? 0;
			if (view.generation < generation || children.generation < generation) return;
			this.view = view;
			this.children = children;
			this.selection = { node: id };
			this.lastNavigation = { ms: performance.now() - started };
		} catch (error) {
			if (ticket === this.request) this.fail(error);
		}
	}

	/** Goes up one level: the folder above becomes the focus and the selection. */
	async up(): Promise<void> {
		const ancestors = this.view?.ancestors ?? [];
		if (ancestors.length > 1) await this.focus(ancestors[ancestors.length - 2].id);
	}

	/** Selects block `index` of the view (from the icicle). */
	select(index: number): void {
		if (this.view && index >= 0 && index < this.view.nodes.length) {
			this.selection = selectionOfBlock(this.view, index);
		}
	}

	/** Selects a child of the focus or its loose files (from the list). */
	selectNode(selection: Selection): void {
		this.selection = selection;
	}

	/**
	 * Marks or unmarks a block of the view or a child of the focus; nothing happens if it cannot
	 * be marked. Returns whether the cart changed.
	 */
	toggleMark(target: MarkTarget): boolean {
		const next = toggle(this.cart, target);
		if (next === this.cart) return false;
		this.cart = next;
		return true;
	}

	/** Whether `id` is marked by itself (not because a folder above it is). */
	isMarked(id: NodeId): boolean {
		return isMarked(this.cart, id);
	}

	/** Takes a mark out of the cart (its chip's remove button). */
	unmark(id: NodeId): void {
		this.cart = remove(this.cart, id);
	}

	/** The mark target of block `index` of the view. */
	blockTarget(index: number): MarkTarget | undefined {
		return this.view && index >= 0 && index < this.view.nodes.length
			? blockMarkTarget(this.view, index)
			: undefined;
	}

	/** The mark target of a child of the focus (a row of the list); `undefined` for loose files. */
	childTarget(child: ChildEntry): MarkTarget | undefined {
		return this.view ? { ...child, chain: chainOfChild(this.view) } : undefined;
	}

	/**
	 * Opens the confirmation with the marked items and their full paths, the Trash selected (D2).
	 * A mark that is no longer in the scan is taken out of the cart; their names are returned.
	 */
	async openReview(): Promise<string[]> {
		if (this.cart.marks.length === 0 || this.deletion.step !== 'closed' || this.undoing) return [];
		const marks = this.cart.marks;
		const details = await Promise.allSettled(
			marks.map((m) => this.backend.getNode(this.scanId, m.id))
		);
		const items: ConfirmItem[] = [];
		const gone: string[] = [];
		details.forEach((detail, i) => {
			if (detail.status === 'fulfilled') {
				const { id, name, path, bytes } = detail.value;
				items.push({ id, name, path, bytes });
			} else {
				gone.push(marks[i].name);
				this.cart = remove(this.cart, marks[i].id);
			}
		});
		if (items.length > 0) this.deletion = { step: 'confirm', items, mode: 'trash' };
		return gone;
	}

	/** Picks the Trash or the permanent deletion in the confirmation. */
	setMode(mode: DeleteMode): void {
		if (this.deletion.step === 'confirm') this.deletion = { ...this.deletion, mode };
	}

	/**
	 * Deletes what the confirmation lists, the only way anything is deleted. Returns the report
	 * when everything went well (the screen shows its toast); otherwise the dialog shows the
	 * result or why nothing was deleted.
	 */
	async confirm(): Promise<DeleteReport | undefined> {
		const step = this.deletion;
		if (step.step !== 'confirm') return undefined;
		const { items, mode } = step;
		this.deletion = {
			step: 'deleting',
			items,
			mode,
			progress: { done: 0, total: items.length, bytes: 0 }
		};
		let report: DeleteReport;
		try {
			report = await this.backend.deleteNodes(
				this.scanId,
				items.map((i) => i.id),
				mode,
				(progress) => {
					if (this.deletion.step === 'deleting') this.deletion = { ...this.deletion, progress };
				}
			);
		} catch (error) {
			this.deletion = { step: 'rejected', error: rejectionOf(error), items };
			return undefined;
		}
		this.cart = remainingCart(this.cart, report);
		if (report.generation === null) {
			// The scan was closed meanwhile: there is no tree left to show.
			this.deletion = CLOSED;
			this.lost();
			return undefined;
		}
		await this.refresh(this.view && jumpTarget(this.view, report));
		if (afterReport(report) === 'done') {
			this.deletion = CLOSED;
			return report;
		}
		this.deletion = { step: 'result', report, items, offer: noTrashOffer(report, items) };
		return undefined;
	}

	/** «Eliminar definitivamente…» in the result: back to the confirmation with what had no Trash. */
	offerPermanent(): void {
		const step = this.deletion;
		if (step.step === 'result' && step.offer.length > 0) {
			this.deletion = { step: 'confirm', items: step.offer, mode: 'permanent' };
		}
	}

	/** Closes the dialog, except while deleting (it cannot be stopped). */
	closeDeletion(): void {
		if (this.deletion.step !== 'deleting') this.deletion = CLOSED;
	}

	/**
	 * Undoes the last deletion to the Trash (add-undo-delete, D6): once at a time, then the new
	 * summary, drive and views, keeping the focus (only its ancestors grow). The cart does not
	 * change: what comes back is not marked again. Returns the report, or why it was refused.
	 */
	async undo(undoId: number): Promise<{ report: UndoReport } | { error: UndoError } | undefined> {
		if (this.undoing || this.deletion.step !== 'closed') return undefined;
		this.undoing = true;
		try {
			let report: UndoReport;
			try {
				report = await this.backend.undoDelete(this.scanId, undoId);
			} catch (error) {
				return { error: undoRejectionOf(error) };
			}
			if (report.generation === null) {
				// The scan was closed meanwhile: there is no tree left to show.
				this.lost();
				return { report };
			}
			await this.refresh(this.view?.focus);
			return { report };
		} finally {
			this.undoing = false;
		}
	}

	/**
	 * The tree changed in the backend: the new summary (generation, bytes in the Trash), the drive
	 * as the system lists it now, and the view of `target`, the closest focus that still exists
	 * (D5).
	 */
	private async refresh(target: NodeId | undefined): Promise<void> {
		const view = this.view;
		const before = this.selection;
		try {
			const [summary, drives] = await Promise.all([
				this.backend.getTreeSummary(this.scanId),
				this.backend.listDrives().catch(() => undefined)
			]);
			this.summary = summary;
			if (drives) this.drive = drives.find((d) => d.mountPoint === summary.rootPath);
		} catch (error) {
			this.fail(error);
			return;
		}
		if (!view || target === undefined) return;
		await this.focus(target);
		if (this.view) this.selection = keptSelection(before, view.focus, this.view, this.children);
	}

	/** An action of the menu found the scan closed: show «No hay ningún análisis abierto». */
	lost(): void {
		this.fail({ code: 'scanNotOpen' });
	}

	/** Frees the tree in the backend (back to Drives, or before scanning again). */
	async close(): Promise<void> {
		await this.backend.closeScan(this.scanId).catch(() => {});
	}

	private fail(error: unknown) {
		this.error = errorCode(error);
		this.status = 'error';
	}
}
