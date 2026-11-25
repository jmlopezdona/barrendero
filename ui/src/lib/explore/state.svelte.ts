// State of the Explorer screen (add-icicle-explorer, D5): what is loaded from the backend, the
// focus and the selection. Everything comes from the tree the backend keeps, so it works after
// a reload in the real app. A view that arrives after another navigation was asked for, or that
// was computed from an older tree, is dropped.

import type { Backend, Drive, NodeId, TreeError, TreeSummary, View } from '#lib/ipc/types.ts';

/** The icicle shows 4 levels until there is a Settings screen (RF-EXP-1). */
export const DEPTH = 4;
/** Narrowest block, as a fraction of the focus: the backend's minimum. */
export const MIN_FRACTION = 0.003;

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
	/** Index of the selected block in `view.nodes`. */
	selected = $state(0);
	/** Time from asking for a view to having it, for the RNF-2 measurement (a new object each time). */
	lastNavigation = $state<{ ms: number } | undefined>();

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
			const view = await this.backend.getView(this.scanId, id, DEPTH, MIN_FRACTION);
			if (ticket !== this.request) return;
			if (this.summary && view.generation < this.summary.generation) return;
			this.view = view;
			this.selected = 0;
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

	select(index: number): void {
		if (this.view && index >= 0 && index < this.view.nodes.length) this.selected = index;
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
