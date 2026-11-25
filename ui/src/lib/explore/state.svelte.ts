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
import type {
	Backend,
	ChildEntry,
	Drive,
	FolderChildren,
	NodeId,
	TreeError,
	TreeSummary,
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
