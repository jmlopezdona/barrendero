// Simulated scanned trees for the mock backend (add-folder-views, D4). Turns a fixture of
// `ui/fixtures/trees/` into an arena like the Rust one and answers `getTreeSummary`, `getView`,
// `getNode` and `getChildren` with the same contract: the same view algorithm and bound as
// `crates/barrendero-core/src/view.rs`, the same list as `children.rs`, and the same rejection
// codes. The kinds and the protected paths come from the fixture: the mock does not duplicate
// the classification rules nor the protected paths (add-protected-paths, D7).

import edgeCases from '../../../fixtures/trees/edge-cases.json' with { type: 'json' };
import macos from '../../../fixtures/trees/macos.json' with { type: 'json' };
import windows from '../../../fixtures/trees/windows.json' with { type: 'json' };
import { hugeStore } from './mock-huge.ts';
import type {
	ChildEntry,
	FolderChildren,
	Kind,
	NodeDetail,
	NodeId,
	TreeError,
	TreeSummary,
	View,
	ViewNode
} from './types.ts';

/**
 * One entry of a tree fixture. A folder without `children` stands for one whose content is not
 * detailed: its `bytes` are in subfolders that are not listed (`hasChildren`, nothing visible
 * below). `loose` entries are the loose files of their folder («Otros ficheros»), not nodes.
 */
export interface FixtureNode {
	name?: string;
	/** Inherited from the folder when missing; required on the root. */
	kind?: Kind;
	/** A large file. */
	file?: boolean;
	loose?: boolean;
	unreadable?: boolean;
	/**
	 * Protected (RF-PRT-1): `self` the entry itself, `tree` the entry and everything inside. The
	 * root is always protected. Folders that hold a protected entry must say so too.
	 */
	protected?: 'self' | 'tree';
	/** Size on disk, in bytes, of a leaf. */
	bytes?: number;
	/** Files and folders inside a leaf (folders not counting itself). */
	files?: number;
	dirs?: number;
	children?: FixtureNode[];
}

export interface TreeFixture {
	description: string;
	root: FixtureNode;
}

export const TREE_FIXTURES = {
	macos,
	windows,
	'edge-cases': edgeCases
} as Record<string, TreeFixture>;

/** Same limits as the core (`view.rs`). */
export const MIN_DEPTH = 2;
export const MAX_DEPTH = 5;
export const MIN_FRACTION = 0.003;
export const MAX_BLOCKS = 1400;
/** Same limit as the core (`children.rs`). */
export const MAX_CHILDREN = 1000;

export interface ArenaNode {
	name: string;
	parent: number | null;
	/** Largest first, ties by name. */
	children: ArrayLike<number> & Iterable<number>;
	totalBytes: number;
	/** Loose files («Otros ficheros»). */
	ownBytes: number;
	files: number;
	dirs: number;
	kind: Kind;
	isFile: boolean;
	unreadable: boolean;
	/** Barrendero never deletes it (RF-PRT-1). */
	protected: boolean;
	/** A leaf folder whose content is not detailed in the fixture. */
	undetailed: boolean;
}

/**
 * Where a simulated tree keeps its nodes (add-icicle-explorer, D6): the fixtures as objects, the
 * generated 2-million-folder tree in typed arrays (`mock-huge.ts`). Ids grow from parent to child.
 */
export interface NodeStore {
	readonly count: number;
	readonly rootPath: string;
	/** Unreadable folders in the whole tree. */
	readonly unreadable: number;
	node(id: number): ArenaNode;
}

/** A tree fixture as an arena: ids in preorder, so a parent always has a smaller id. */
class FixtureStore implements NodeStore {
	readonly nodes: ArenaNode[] = [];
	readonly rootPath: string;

	constructor(fixture: TreeFixture) {
		const root = fixture.root;
		this.rootPath = root.name ?? '';
		this.add(root, null, root.kind ?? 'docs', false);
		this.unreadable = this.nodes.filter((node) => node.unreadable).length;
	}

	readonly unreadable: number;

	get count(): number {
		return this.nodes.length;
	}

	node(id: number): ArenaNode {
		return this.nodes[id];
	}

	private add(entry: FixtureNode, parent: number | null, inherited: Kind, inside: boolean): number {
		const id = this.nodes.length;
		const kind = entry.kind ?? inherited;
		const isFile = entry.file === true;
		const node: ArenaNode = {
			name: entry.name ?? '',
			parent,
			children: [],
			totalBytes: 0,
			ownBytes: 0,
			files: 0,
			dirs: 0,
			kind,
			isFile,
			unreadable: entry.unreadable === true,
			protected: parent === null || inside || entry.protected !== undefined,
			undetailed: false
		};
		this.nodes.push(node);
		if (!entry.children) {
			node.totalBytes = entry.bytes ?? 0;
			node.files = isFile ? 1 : (entry.files ?? 0);
			node.dirs = entry.dirs ?? 0;
			node.undetailed = !isFile && !node.unreadable && node.totalBytes > 0;
			return id;
		}
		const sized = (child: FixtureNode) => (child.children ? sizeOf(child) : (child.bytes ?? 0));
		const children = [...entry.children]
			.filter((child) => !child.loose)
			.sort((a, b) => sized(b) - sized(a) || compareNames(a.name ?? '', b.name ?? ''));
		for (const loose of entry.children.filter((child) => child.loose)) {
			node.ownBytes += loose.bytes ?? 0;
			node.files += loose.files ?? 0;
		}
		node.totalBytes = node.ownBytes;
		for (const child of children) {
			const childId = this.add(child, id, kind, inside || entry.protected === 'tree');
			const added = this.nodes[childId];
			(node.children as number[]).push(childId);
			node.totalBytes += added.totalBytes;
			node.files += added.files;
			node.dirs += added.dirs + (added.isFile ? 0 : 1);
		}
		return id;
	}
}

/** A simulated scanned tree with the same contract as the core's views and details. */
export class MockTree {
	readonly rootPath: string;
	readonly generation = 0;
	private readonly separator: string;
	private readonly store: NodeStore;

	constructor(source: TreeFixture | NodeStore) {
		this.store = 'node' in source ? source : new FixtureStore(source);
		this.rootPath = this.store.rootPath;
		this.separator = /^[A-Za-z]:\\/.test(this.rootPath) ? '\\' : '/';
	}

	/** Every node, in id order (only for the small fixture trees: tests). */
	get nodes(): ArenaNode[] {
		return Array.from({ length: this.store.count }, (_, id) => this.store.node(id));
	}

	get count(): number {
		return this.store.count;
	}

	get root(): NodeId {
		return 0;
	}

	contains(id: NodeId): boolean {
		return Number.isInteger(id) && id >= 0 && id < this.store.count;
	}

	path(id: NodeId): string {
		const names: string[] = [];
		for (let current: number | null = id; current !== null && current !== 0;) {
			names.push(this.store.node(current).name);
			current = this.store.node(current).parent;
		}
		const tail = names.reverse().join(this.separator);
		if (!tail) return this.rootPath;
		return this.rootPath.endsWith(this.separator)
			? this.rootPath + tail
			: this.rootPath + this.separator + tail;
	}

	/** Unreadable folders in the tree. */
	get unreadable(): number {
		return this.store.unreadable;
	}

	summary(complete: boolean): TreeSummary {
		const root = this.store.node(0);
		return {
			root: 0,
			rootPath: this.rootPath,
			complete,
			bytes: root.totalBytes,
			files: root.files,
			dirs: root.dirs,
			unreadable: this.unreadable,
			generation: this.generation
		};
	}

	/** Details of one node. Throws `noSuchNode`. */
	detail(id: NodeId): NodeDetail {
		if (!this.contains(id)) throw treeError('noSuchNode');
		const node = this.store.node(id);
		return {
			id,
			name: node.name,
			path: this.path(id),
			bytes: node.totalBytes,
			files: node.files,
			dirs: node.dirs,
			kind: node.kind,
			isFile: node.isFile,
			unreadable: node.unreadable,
			protected: node.protected
		};
	}

	/**
	 * The `limit` largest children of `node` and what is left out (design D2 of
	 * `add-folder-panel`), or a `TreeError` thrown.
	 */
	children(id: NodeId, limit: number): FolderChildren {
		if (!Number.isInteger(limit) || limit < 1 || limit > MAX_CHILDREN) {
			throw treeError('invalidLimit');
		}
		if (!this.contains(id)) throw treeError('noSuchNode');
		const node = this.store.node(id);
		if (node.isFile) throw treeError('notAFolder');
		if (node.undetailed) {
			// Its content is subfolders the fixture does not list: all of it is left out.
			const total = Math.max(1, node.dirs);
			return {
				generation: this.generation,
				node: id,
				items: [],
				total,
				restCount: total,
				restBytes: node.totalBytes,
				looseBytes: 0
			};
		}
		const items: ChildEntry[] = [];
		// Children are sorted largest first, ties by name.
		for (let i = 0; i < Math.min(limit, node.children.length); i++) {
			const childId = node.children[i];
			const {
				name,
				totalBytes,
				kind,
				isFile,
				unreadable,
				protected: locked
			} = this.store.node(childId);
			const { hasChildren } = this.block(childId, null, 0, 0, 0);
			items.push({
				id: childId,
				name,
				bytes: totalBytes,
				kind,
				isFile,
				hasChildren,
				unreadable,
				protected: locked
			});
		}
		const shown = items.reduce((sum, item) => sum + item.bytes, 0);
		return {
			generation: this.generation,
			node: id,
			items,
			total: node.children.length,
			restCount: node.children.length - items.length,
			restBytes: node.totalBytes - node.ownBytes - shown,
			looseBytes: node.ownBytes
		};
	}

	/** The view from `focus` (design D2), or a `TreeError` thrown. */
	view(focus: NodeId, depth: number, minFraction: number): View {
		if (!Number.isInteger(depth) || depth < MIN_DEPTH || depth > MAX_DEPTH) {
			throw treeError('invalidDepth');
		}
		// Written so that NaN is refused too.
		if (!(minFraction >= MIN_FRACTION && minFraction <= 1)) throw treeError('invalidFraction');
		if (!this.contains(focus)) throw treeError('noSuchNode');
		const focusNode = this.store.node(focus);
		if (focusNode.isFile) throw treeError('notAFolder');

		const chain: number[] = [];
		for (let current: number | null = focus; current !== null;) {
			chain.push(current);
			current = this.store.node(current).parent;
		}
		chain.reverse();

		const total = focusNode.totalBytes;
		const scale = total === 0 ? 0 : 1 / total;
		const blocks: ViewNode[] = [this.block(focus, null, 0, 0, 1)];
		let levelStart = 0;
		for (let level = 1; level < depth; level++) {
			const levelEnd = blocks.length;
			for (let parentIndex = levelStart; parentIndex < levelEnd; parentIndex++) {
				this.placeChildren(blocks, parentIndex, level, scale, minFraction);
			}
			levelStart = levelEnd;
		}
		return {
			generation: this.generation,
			focus,
			ancestors: chain.map((id) => ({ id, name: this.store.node(id).name })),
			nodes: blocks
		};
	}

	private placeChildren(
		blocks: ViewNode[],
		parentIndex: number,
		level: number,
		scale: number,
		minFraction: number
	): void {
		const parent = blocks[parentIndex];
		if (parent.id === null || parent.isFile || parent.unreadable) return;
		const node = this.store.node(parent.id);
		let offset = parent.offset;
		const ownWidth = node.ownBytes * scale;
		let own: ViewNode | null =
			node.ownBytes > 0 && ownWidth >= minFraction
				? {
						id: null,
						parent: parentIndex,
						level,
						offset: 0,
						width: ownWidth,
						name: '',
						bytes: node.ownBytes,
						kind: node.kind,
						isFile: false,
						hasChildren: false,
						unreadable: false,
						protected: false,
						other: true
					}
				: null;
		const pushOwn = (block: ViewNode) => {
			blocks.push({ ...block, offset });
			offset += block.width;
		};
		for (const child of node.children) {
			const bytes = this.store.node(child).totalBytes;
			const width = bytes * scale;
			// Children are sorted largest first: all the rest are narrower.
			if (width < minFraction) break;
			if (own && own.bytes > bytes) {
				pushOwn(own);
				own = null;
			}
			blocks.push(this.block(child, parentIndex, level, offset, width));
			offset += width;
		}
		if (own) pushOwn(own);
	}

	private block(
		id: number,
		parent: number | null,
		level: number,
		offset: number,
		width: number
	): ViewNode {
		const node = this.store.node(id);
		return {
			id,
			parent,
			level,
			offset,
			width,
			name: node.name,
			bytes: node.totalBytes,
			kind: node.kind,
			isFile: node.isFile,
			hasChildren:
				!node.isFile && !node.unreadable && (node.children.length > 0 || node.undetailed),
			unreadable: node.unreadable,
			protected: node.protected,
			other: false
		};
	}
}

function sizeOf(entry: FixtureNode): number {
	if (!entry.children) return entry.bytes ?? 0;
	return entry.children.reduce((sum, child) => sum + sizeOf(child), 0);
}

/** Like Rust's `str` order: by code point. */
function compareNames(a: string, b: string): number {
	const x = [...a];
	const y = [...b];
	for (let i = 0; i < Math.min(x.length, y.length); i++) {
		const diff = (x[i].codePointAt(0) ?? 0) - (y[i].codePointAt(0) ?? 0);
		if (diff !== 0) return diff;
	}
	return x.length - y.length;
}

/** A rejection with the same shape as the real backend's `TreeError`. */
export function treeError(code: TreeError['code']): TreeError {
	return { code };
}

/** The tree for a finished simulated scan: `name` (from `?tree=`) or the one of its system. */
export function treeFor(name: string | null | undefined, root: string): MockTree {
	if (name === 'huge') return new MockTree(hugeStore());
	const fallback = /^[A-Za-z]:\\/.test(root) ? 'windows' : 'macos';
	return new MockTree(TREE_FIXTURES[name ?? ''] ?? TREE_FIXTURES[fallback]);
}
