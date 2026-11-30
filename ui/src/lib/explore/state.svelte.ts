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
//
// From add-empty-trash (D6) it also knows the Trash of the drive and empties it, after its own
// confirmation. Deleting, undoing and emptying never overlap.
//
// From add-suggestions-screen (D2, D3) it also keeps the suggestions of the scan, asked for again
// whenever the tree changes, and opens the same confirmation with the selected suggestions.
//
// From add-folder-rescan (D5) it also scans one folder again, never at the same time as a
// deletion, an undo or an emptying, and knows whether the scan still matches its drive (drift).
//
// From add-ai-drive-analysis (D6, D7) it also keeps the analysis of the drive with Claude, so that
// it keeps running out of Sugerencias; the confirmation of Sugerencias also lists the Claude
// recommendations the user selected, and after a deletion the analysis is checked again.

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
import { emptyRejectionOf } from './trash.ts';
import { focusAfterRescan, prunedCart, rescanRejectionOf, selectionAfterRescan } from './rescan.ts';
import type { Mark } from './cart.ts';
import { DriveAnalysis } from '#lib/ai/drive.svelte.ts';
import { Suggestions } from '#lib/suggest/state.svelte.ts';
import {
	inScreenOrder,
	pruneClaude,
	selectedClaudeOf,
	selectedOf,
	type ConfirmRow
} from '#lib/suggest/suggest.ts';
import type {
	Backend,
	DeleteMode,
	EmptyTrashError,
	EmptyTrashReport,
	DeleteReport,
	ChildEntry,
	Drive,
	FolderChildren,
	NodeId,
	RescanError,
	RescanProgress,
	RescanReport,
	ScanDrift,
	Recommendation,
	Suggestion,
	TrashInfo,
	TreeError,
	TreeSummary,
	UndoError,
	UndoReport,
	View
} from '#lib/ipc/types.ts';

/**
 * The icicle asks for the most levels the backend gives, 8, and shows the rows that make sense
 * for its size (adapt-icicle-depth, D1; RF-EXP-1).
 */
export const DEPTH = 8;
/**
 * The treemap asks for 5 levels (add-treemap-view): its big blocks
 * have room for what is inside, and a folder without room is drawn flat (`treemap.nest-min`).
 */
export const TREEMAP_DEPTH = 5;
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

/**
 * The selection in `next`, a view of the same focus with other levels (add-treemap-view): the
 * same one if it has a block there, or else the closest folder above it that has one. A child
 * selected in the list without a block stays as it is: the list does not change.
 */
export function selectionAcross(before: View, selection: Selection, next: View): Selection {
	if (blockOf(next, selection) !== undefined) return selection;
	let index = blockOf(before, selection);
	while (index !== undefined) {
		const node = before.nodes[index];
		const id = node.other ? undefined : node.id;
		if (id !== undefined && id !== null && blockOf(next, { node: id }) !== undefined) {
			return { node: id };
		}
		index = node.parent ?? undefined;
	}
	return selection;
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

/**
 * The dialog to empty the Trash (add-empty-trash): closed, asking with the Trash as it was read
 * when it was opened, or emptying (it cannot be closed).
 */
export type EmptyState =
	{ step: 'closed' } | { step: 'confirm'; info: TrashInfo } | { step: 'emptying'; info: TrashInfo };

export const EMPTY_CLOSED: EmptyState = { step: 'closed' };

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
	/** Levels of the view: `DEPTH` for the icicle, `TREEMAP_DEPTH` for the treemap (`setDepth`). */
	depth = $state(DEPTH);
	/** What is marked for deletion (add-deletion-cart). */
	cart = $state<Cart>(EMPTY_CART);
	readonly markedBytes = $derived(total(this.cart));
	/** The step of the deletion dialog (add-deletion-dialog). */
	deletion = $state<DeletionState>(CLOSED);
	/** While the backend undoes a deletion (add-undo-delete): nothing else can be deleted. */
	undoing = $state(false);
	/** The Trash of the drive (add-empty-trash); `undefined` until it is read, or with no drive. */
	trash = $state<TrashInfo | undefined>();
	/** The dialog to empty the Trash (add-empty-trash). */
	empty = $state<EmptyState>(EMPTY_CLOSED);
	/** While «Vaciar Papelera…» reads the Trash before opening its confirmation. */
	openingEmpty = $state(false);
	/** The cleanup suggestions of the scan (add-suggestions-screen). */
	readonly suggestions: Suggestions;
	/** The analysis of the drive with Claude (add-ai-drive-analysis). */
	readonly claude: DriveAnalysis;
	/**
	 * The folder being scanned again (add-folder-rescan): its name, path and what has been
	 * counted; `undefined` when there is none.
	 */
	rescanning = $state<{
		id: NodeId;
		name: string;
		path: string;
		progress?: RescanProgress;
	}>();
	/** How the space in use of the drive compares with what the scan expects (RF-SYN-2). */
	drift = $state<ScanDrift | undefined>();
	/** Whether a deletion, an undo, an emptying or a rescan is open or running: nothing else starts. */
	readonly busy = $derived(
		this.deletion.step !== 'closed' ||
			this.undoing ||
			this.empty.step !== 'closed' ||
			this.rescanning !== undefined
	);

	private request = 0;
	/** The last reading of the Trash asked for: an older one that arrives later is dropped. */
	private trashRequest = 0;
	/**
	 * The reading of the Trash in progress. It runs in the background: measuring a big Trash takes
	 * a while, and neither the Explorer nor the deletion dialog waits for it.
	 */
	trashRead: Promise<void> = Promise.resolve();

	constructor(
		private backend: Backend,
		readonly scanId: number
	) {
		this.suggestions = new Suggestions(backend, scanId, () => this.lost());
		this.claude = new DriveAnalysis(backend, scanId, () => this.lost());
	}

	/** The Claude recommendations of the analysis of the drive, as shown. */
	get claudeRecommendations(): Recommendation[] {
		return this.claude.report?.recommendations ?? [];
	}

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
			this.trashRead = this.loadTrash();
			// In the background: the Explorer does not wait for the suggestions.
			void this.suggestions.load();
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
				this.backend.getView(this.scanId, id, this.depth, MIN_FRACTION),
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

	/**
	 * Asks for the view of the same focus with `depth` levels, when the map changes between the
	 * icicle and the treemap (add-treemap-view). The selection stays, or goes to its closest folder
	 * that the new view has; the list, the marks and the cart do not change.
	 */
	async setDepth(depth: number): Promise<void> {
		if (depth === this.depth) return;
		this.depth = depth;
		const before = this.view;
		if (!before) return;
		const ticket = ++this.request;
		try {
			const view = await this.backend.getView(this.scanId, before.focus, depth, MIN_FRACTION);
			if (ticket !== this.request) return;
			if (view.generation < (this.summary?.generation ?? 0)) return;
			this.selection = selectionAcross(before, this.selection, view);
			this.view = view;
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
		if (this.cart.marks.length === 0 || this.busy) return [];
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

	/**
	 * «Revisar y borrar…» in Sugerencias (add-suggestions-screen, D3): the same confirmation, with
	 * the nodes of the selected suggestions and one row per suggestion (`build`). Suggestions
	 * computed from an older tree are asked for again first. Nothing is asked per node.
	 */
	async openSuggested(
		build: (selected: Suggestion[], claude: Recommendation[]) => ConfirmRow[]
	): Promise<void> {
		if (this.busy || !this.summary) return;
		await this.suggestions.ensureFresh(this.summary.generation);
		const list = this.suggestions.list;
		if (!list || this.busy) return;
		const selection = this.suggestions.selection;
		const selected = inScreenOrder(selectedOf(list.items, selection));
		// Claude's (add-ai-drive-analysis, D7): one inside another selected one goes with it.
		const claude = nested(selectedClaudeOf(this.claudeRecommendations, selection));
		if (selected.length === 0 && claude.length === 0) return;
		const items = selected.flatMap((s) =>
			s.nodes.map((id): ConfirmItem => ({ id, name: '', path: '', bytes: 0 }))
		);
		for (const rec of claude) {
			// «Vaciar su contenido»: the folders and large files inside, as a rule on the contents.
			const ids =
				rec.action === 'deleteContents'
					? (await this.backend.getChildren(this.scanId, rec.node, MAX_CONTENTS)).items
							.filter((child) => !child.protected)
							.map((child) => child.id)
					: [rec.node];
			for (const id of ids) items.push({ id, name: '', path: '', bytes: 0 });
		}
		if (this.busy || items.length === 0) return;
		this.deletion = { step: 'confirm', items, mode: 'trash', rows: build(selected, claude) };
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
		const { items, mode, rows } = step;
		this.deletion = {
			step: 'deleting',
			items,
			mode,
			rows,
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
			const rejection = rejectionOf(error);
			// The node the backend points at, by its name (the nodes of a suggestion have none yet).
			const described =
				rows && 'node' in rejection ? await this.describe(items, [rejection.node]) : items;
			this.deletion = { step: 'rejected', error: rejection, items: described, rows };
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
		// A suggestion may have held or been inside a marked folder: the marks get their new size.
		if (rows) await this.refreshMarks();
		if (afterReport(report) === 'done') {
			this.deletion = CLOSED;
			return report;
		}
		const failed = report.items
			.filter(({ outcome }) => outcome.status === 'failed')
			.map((item) => item.node);
		const described = rows ? await this.describe(items, failed) : items;
		this.deletion = {
			step: 'result',
			report,
			items: described,
			offer: noTrashOffer(report, described),
			rows
		};
		return undefined;
	}

	/**
	 * The name, path and size of the nodes `ids` that are still in the tree, for the result, the
	 * offer without a Trash and the rejection of a deletion of suggestions: only those, never all.
	 */
	private async describe(items: ConfirmItem[], ids: readonly NodeId[]): Promise<ConfirmItem[]> {
		const wanted = ids.filter((id, i) => ids.indexOf(id) === i);
		const found = await Promise.all(
			wanted.map((id) => this.backend.getNode(this.scanId, id).catch(() => undefined))
		);
		const byId: Record<NodeId, ConfirmItem> = {};
		for (const node of found) {
			if (node)
				byId[node.id] = { id: node.id, name: node.name, path: node.path, bytes: node.bytes };
		}
		return items.map((i) => byId[i.id] ?? i);
	}

	/** The marks with their size now; one no longer in the tree leaves the cart. */
	private async refreshMarks(): Promise<void> {
		const marks = this.cart.marks;
		if (marks.length === 0) return;
		const nodes = await Promise.all(
			marks.map((m) => this.backend.getNode(this.scanId, m.id).catch(() => undefined))
		);
		this.cart = {
			marks: marks.flatMap((m, i) => {
				const node = nodes[i];
				return node ? [{ ...m, bytes: node.bytes }] : [];
			})
		};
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
		if (this.busy) return undefined;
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
	 * Reads the Trash of the drive again; `undefined` if there is no drive or it cannot be read.
	 * Only the last reading asked for is kept.
	 */
	async loadTrash(): Promise<void> {
		const request = ++this.trashRequest;
		const drive = this.drive;
		const info = drive
			? await this.backend.getTrashInfo(drive.id).catch(() => undefined)
			: undefined;
		if (request === this.trashRequest) this.trash = info;
	}

	/**
	 * «Vaciar Papelera…» (add-empty-trash): reads the Trash again, so that the confirmation says
	 * what is in it now, and opens it. Nothing is emptied here.
	 */
	async openEmpty(): Promise<void> {
		if (this.busy || this.openingEmpty) return;
		this.openingEmpty = true;
		try {
			await (this.trashRead = this.loadTrash());
		} finally {
			this.openingEmpty = false;
		}
		if (this.trash && !this.busy) this.empty = { step: 'confirm', info: this.trash };
	}

	/** Closes the dialog, except while emptying (it cannot be stopped). */
	closeEmpty(): void {
		if (this.empty.step === 'confirm') this.empty = EMPTY_CLOSED;
	}

	/**
	 * Empties the Trash the confirmation shows, the only way it is emptied. Then the new summary,
	 * drive, Trash and views (the tree only changes if it holds the Trash folder), keeping the
	 * focus. Returns the report, or why it was refused (nothing changed then).
	 */
	async emptyTrash(): Promise<
		{ report: EmptyTrashReport } | { error: EmptyTrashError } | undefined
	> {
		const step = this.empty;
		const drive = this.drive;
		if (step.step !== 'confirm' || step.info.state.status !== 'available' || !drive) {
			return undefined;
		}
		this.empty = { step: 'emptying', info: step.info };
		try {
			let report: EmptyTrashReport;
			try {
				report = await this.backend.emptyTrash(drive.id, this.scanId);
			} catch (error) {
				return { error: emptyRejectionOf(error) };
			}
			await this.refresh(this.view?.focus);
			// An emptied Trash is measured at once: the drive bar is right when the dialog closes.
			await this.trashRead;
			return { report };
		} finally {
			this.empty = EMPTY_CLOSED;
		}
	}

	/** «Abrir la Papelera» when it cannot be read: opens it in Finder or File Explorer. */
	async openTrash(): Promise<EmptyTrashError | undefined> {
		const drive = this.drive;
		if (this.empty.step !== 'confirm' || !drive) return undefined;
		this.empty = EMPTY_CLOSED;
		try {
			await this.backend.openTrash(drive.id);
			return undefined;
		} catch (error) {
			return emptyRejectionOf(error);
		}
	}

	/**
	 * The tree changed in the backend: the new summary (generation, bytes in the Trash), the drive
	 * as the system lists it now, and the view of `target`, the closest focus that still exists
	 * (D5). The Trash is read again in the background (`trashRead`).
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
		this.trashRead = this.loadTrash();
		const list = this.suggestions.list;
		if (!list || list.generation < this.summary.generation) void this.suggestions.load();
		// What was deleted, or what a rule now covers, leaves Claude's analysis and the selection.
		void this.claude.reload().then(() => {
			this.suggestions.setSelection(
				pruneClaude(this.suggestions.selection, this.claudeRecommendations)
			);
		});
		if (!view || target === undefined) return;
		await this.focus(target);
		if (this.view) this.selection = keptSelection(before, view.focus, this.view, this.children);
	}

	/**
	 * Scans folder `id` again (add-folder-rescan, D5), once at a time and never during a deletion,
	 * an undo or an emptying. Then the marks inside it leave the cart, the focus and the selection
	 * inside it go up to it (to its parent if it is gone), and the new summary, drive, Trash, views
	 * and suggestions arrive. Returns the report and the marks taken out, or why it was refused
	 * (nothing changed then).
	 */
	async rescan(
		id: NodeId,
		name: string,
		path: string
	): Promise<{ report: RescanReport; removed: Mark[] } | { error: RescanError } | undefined> {
		if (this.busy) return undefined;
		this.rescanning = { id, name, path };
		try {
			let report: RescanReport;
			try {
				report = await this.backend.rescanFolder(this.scanId, id, (progress) => {
					if (this.rescanning?.id === id) this.rescanning = { ...this.rescanning, progress };
				});
			} catch (error) {
				const rejection = rescanRejectionOf(error);
				if (rejection.code === 'scanNotOpen') this.lost();
				return { error: rejection };
			}
			const pruned = prunedCart(this.cart, id, report.gone);
			this.cart = pruned.cart;
			const view = this.view;
			const selection = view && selectionAfterRescan(view, this.selection, id, report.gone);
			await this.refresh(view && focusAfterRescan(view, id, report.gone));
			const nextView = this.view;
			if (selection && nextView && 'node' in selection) {
				const shown =
					nextView.nodes.some((n) => n.id === selection.node) ||
					nextView.focus === selection.node ||
					(this.children?.items.some((c) => c.id === selection.node) ?? false);
				if (shown) this.selection = selection;
			}
			// The marks kept may have changed size (the folder itself, or one holding it).
			await this.refreshMarks();
			return { report, removed: pruned.removed };
		} finally {
			this.rescanning = undefined;
		}
	}

	/** «Cancelar» while a folder is scanned again: it ends with `cancelled`, nothing changed. */
	async cancelRescan(): Promise<void> {
		if (this.rescanning) await this.backend.cancelRescan(this.scanId).catch(() => {});
	}

	/**
	 * Asks whether the scan still matches its drive (RF-SYN-2): when the Explorer opens, when the
	 * window comes back and when the space of the drives changes. A failure keeps what was known.
	 */
	async checkDrift(): Promise<void> {
		try {
			this.drift = await this.backend.getScanDrift(this.scanId);
		} catch {
			// Nothing to tell: the banner keeps its state.
		}
	}

	/** An action of the menu found the scan closed: show «No hay ningún análisis abierto». */
	lost(): void {
		this.fail({ code: 'scanNotOpen' });
	}

	/** Frees the tree in the backend (back to Drives, or before scanning again). */
	async close(): Promise<void> {
		this.claude.close();
		await this.backend.closeScan(this.scanId).catch(() => {});
	}

	private fail(error: unknown) {
		this.error = errorCode(error);
		this.status = 'error';
	}
}

/** The most children «Vaciar su contenido» deletes at once, as a rule on the contents (D5). */
const MAX_CONTENTS = 10_000;

/** Without the recommendations inside another one of the list (its folder goes whole). */
function nested(recs: readonly Recommendation[]): Recommendation[] {
	const inside = (path: string, folder: string) =>
		path !== folder && (path.startsWith(`${folder}/`) || path.startsWith(`${folder}\\`));
	return recs.filter((rec) => !recs.some((other) => inside(rec.path, other.path)));
}
