// A generated tree of 2 million folders for the simulated backend (`?tree=huge`,
// add-icicle-explorer, D6), to measure the icicle with a tree of the size of RNF-2 in the
// browser. Kept in typed arrays (about 80 MB): two million objects would not fit comfortably in
// a browser tab. Generated with a fixed seed, so every run sees the same tree.
//
// Shape: breadth first, so the children of a folder have consecutive ids greater than their
// parent's; a dozen top folders with one kind each, about 4.5 subfolders per folder below,
// leaf sizes with a long tail and loose files in a third of the folders.

import type { Kind } from './types.ts';
import type { ArenaNode, NodeStore } from './mock-tree.ts';

export const HUGE_FOLDERS = 2_000_000;

const KINDS: Kind[] = ['sys', 'docs', 'cache', 'dev', 'media', 'apps'];
const TOP = ['System', 'Users', 'Library', 'Applications', 'private', 'opt'];

/** Small fast PRNG (mulberry32). */
function random(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export class HugeStore implements NodeStore {
	readonly count: number;
	readonly rootPath = '/';
	readonly unreadable = 0;
	private readonly parent: Int32Array;
	private readonly childStart: Uint32Array;
	private readonly childCount: Uint32Array;
	/** Children of each folder, largest first: `order[childStart … childStart + childCount)`. */
	private readonly order: Uint32Array;
	private readonly total: Float64Array;
	private readonly own: Float64Array;
	private readonly files: Float64Array;
	private readonly dirs: Float64Array;
	private readonly kind: Uint8Array;

	constructor(count = HUGE_FOLDERS, seed = 20261125) {
		const rnd = random(seed);
		this.count = count;
		this.parent = new Int32Array(count);
		this.childStart = new Uint32Array(count);
		this.childCount = new Uint32Array(count);
		this.total = new Float64Array(count);
		this.own = new Float64Array(count);
		this.files = new Float64Array(count);
		this.dirs = new Float64Array(count);
		this.kind = new Uint8Array(count);
		const depth = new Uint8Array(count);

		// Breadth first: each folder takes the next free ids for its children.
		this.parent[0] = -1;
		let next = 1;
		for (let i = 0; i < count; i++) {
			let k = 0;
			if (next < count) {
				if (depth[i] === 0) k = 12;
				else if (depth[i] === 1) k = 8 + Math.floor(rnd() * 9);
				else k = Math.floor(rnd() * 10);
				k = Math.min(k, count - next);
			}
			this.childStart[i] = next;
			this.childCount[i] = k;
			for (let c = next; c < next + k; c++) {
				this.parent[c] = i;
				depth[c] = depth[i] + 1;
				this.kind[c] = depth[i] === 0 ? (c - 1) % KINDS.length : this.kind[i];
			}
			next += k;
		}

		// Sizes: leaves with a long tail, loose files in a third of the folders.
		for (let i = 0; i < count; i++) {
			const leaf = this.childCount[i] === 0;
			const own = leaf
				? Math.floor(2 ** (10 + rnd() * 20))
				: rnd() < 0.33
					? Math.floor(2 ** (8 + rnd() * 18))
					: 0;
			this.own[i] = own;
			this.total[i] = own;
			this.files[i] = own > 0 ? 1 + Math.floor(rnd() * 40) : 0;
		}
		for (let i = count - 1; i > 0; i--) {
			const p = this.parent[i];
			this.total[p] += this.total[i];
			this.files[p] += this.files[i];
			this.dirs[p] += this.dirs[i] + 1;
		}

		// Children largest first, as the core keeps them.
		this.order = new Uint32Array(count);
		for (let i = 0; i < count; i++) this.order[i] = i;
		const total = this.total;
		for (let i = 0; i < count; i++) {
			const k = this.childCount[i];
			if (k > 1) {
				const start = this.childStart[i];
				this.order.subarray(start, start + k).sort((a, b) => total[b] - total[a] || a - b);
			}
		}
	}

	private name(id: number): string {
		if (id === 0) return '/';
		const p = this.parent[id];
		if (p === 0) return TOP[(id - 1) % TOP.length] + (id > TOP.length ? `-${id}` : '');
		return `carpeta-${id}`;
	}

	node(id: number): ArenaNode {
		const start = this.childStart[id];
		const k = this.childCount[id];
		return {
			name: this.name(id),
			parent: id === 0 ? null : this.parent[id],
			children: this.order.subarray(start, start + k),
			totalBytes: this.total[id],
			// A leaf's size is its own files: as loose files they would not show as a block.
			ownBytes: k === 0 ? 0 : this.own[id],
			files: this.files[id],
			dirs: this.dirs[id],
			kind: id === 0 ? 'sys' : KINDS[this.kind[id]],
			isFile: false,
			unreadable: false,
			// Generated names match no rule: only the drive's root is protected.
			protected: id === 0,
			undetailed: false
		};
	}
}

let shared: HugeStore | undefined;

/** The generated tree, built once per page (it takes about a second). */
export function hugeStore(): HugeStore {
	shared ??= new HugeStore();
	return shared;
}
