// The deletion cart (add-deletion-cart, D1): what is marked for deletion. It lives only in the UI
// until the deletion is confirmed (02-arquitectura §6). Pure and immutable, tested in cart.test.ts.
//
// Each mark keeps the chain of its ancestors, which the view already gives, so «is this inside a
// marked folder?», «marking a folder unmarks its descendants» and the total need nothing from the
// backend.

import type { Kind, NodeId, View } from '#lib/ipc/types.ts';

/** A folder or large file marked for deletion. */
export type Mark = {
	id: NodeId;
	name: string;
	bytes: number;
	kind: Kind;
	isFile: boolean;
	/** Ids from the root to the parent of `id`. */
	chain: NodeId[];
};

/** The marks in marking order (the order of the chips). */
export type Cart = { readonly marks: readonly Mark[] };

export const EMPTY_CART: Cart = { marks: [] };

/**
 * Why an item cannot be marked: protected (RF-DEL-8), the loose files of a folder, or already
 * inside a marked folder. `undefined` if it can.
 */
export type MarkReason = 'protected' | 'loose' | 'inside';

/** What the cart needs to know about a block or a row to mark it. */
export type MarkTarget = {
	/** `undefined` for the loose files («Otros ficheros»). */
	id: NodeId | undefined;
	name: string;
	bytes: number;
	kind: Kind;
	isFile: boolean;
	protected: boolean;
	/** Ids from the root to its parent. */
	chain: readonly NodeId[];
};

export function isMarked(cart: Cart, id: NodeId): boolean {
	return cart.marks.some((m) => m.id === id);
}

/** The mark that is `id` or one of its ancestors (`chain`), if any. O(marks + depth). */
export function coveringMark(
	cart: Cart,
	chain: readonly NodeId[],
	id: NodeId | undefined
): Mark | undefined {
	if (cart.marks.length === 0) return undefined;
	const byId = new Map(cart.marks.map((m) => [m.id, m]));
	if (id !== undefined && byId.has(id)) return byId.get(id);
	for (let i = chain.length - 1; i >= 0; i--) {
		const mark = byId.get(chain[i]);
		if (mark) return mark;
	}
	return undefined;
}

/** Why `target` cannot be marked or unmarked by itself, or `undefined`. */
export function markReason(cart: Cart, target: MarkTarget): MarkReason | undefined {
	if (target.protected) return 'protected';
	if (target.id === undefined) return 'loose';
	if (coveringMark(cart, target.chain, undefined)) return 'inside';
	return undefined;
}

/**
 * Marks `target`, or unmarks it if it is marked. Nothing changes if it cannot be marked (the UI
 * already disables it; this is defence in depth). Marking a folder unmarks its descendants.
 */
export function toggle(cart: Cart, target: MarkTarget): Cart {
	if (target.id !== undefined && isMarked(cart, target.id)) return remove(cart, target.id);
	if (markReason(cart, target) || target.id === undefined) return cart;
	const id = target.id;
	const mark: Mark = {
		id,
		name: target.name,
		bytes: target.bytes,
		kind: target.kind,
		isFile: target.isFile,
		chain: [...target.chain]
	};
	return { marks: [...cart.marks.filter((m) => !m.chain.includes(id)), mark] };
}

export function remove(cart: Cart, id: NodeId): Cart {
	return { marks: cart.marks.filter((m) => m.id !== id) };
}

/** Bytes marked; marks never overlap, so nothing is counted twice. */
export function total(cart: Cart): number {
	return cart.marks.reduce((sum, m) => sum + m.bytes, 0);
}

/** The marked nodes, for the deletion (2.3). */
export function ids(cart: Cart): NodeId[] {
	return cart.marks.map((m) => m.id);
}

/** Ids from the root to the focus of the view, both included. */
function focusChain(view: View): NodeId[] {
	return view.ancestors.map((a) => a.id);
}

/** The chain of a child of the focus (a row of the list): the root to the focus. */
export function chainOfChild(view: View): NodeId[] {
	return focusChain(view);
}

/** The chain of block `index` of the view: the root to the block above it. */
export function chainOfBlock(view: View, index: number): NodeId[] {
	const inView: NodeId[] = [];
	let parent = view.nodes[index]?.parent ?? null;
	while (parent !== null && parent > 0) {
		const node = view.nodes[parent];
		inView.unshift(node.id ?? view.focus);
		parent = node.parent;
	}
	if (index === 0) return focusChain(view).slice(0, -1);
	return [...focusChain(view), ...inView];
}

/** The target of block `index` of the view. */
export function blockMarkTarget(view: View, index: number): MarkTarget {
	const node = view.nodes[index];
	return {
		id: node.other ? undefined : (node.id ?? view.focus),
		name: node.name,
		bytes: node.bytes,
		kind: node.kind,
		isFile: node.isFile,
		protected: node.protected,
		chain: chainOfBlock(view, index)
	};
}

/**
 * The indices of the blocks of the view that are marked or inside a marked folder, for the
 * stripes and the accessible labels. O(blocks), each block asking its parent.
 */
export function markedBlocks(cart: Cart, view: View): Set<number> {
	const out = new Set<number>();
	if (cart.marks.length === 0) return out;
	const marked = new Set(cart.marks.map((m) => m.id));
	const focusCovered = focusChain(view).some((id) => marked.has(id));
	view.nodes.forEach((node, i) => {
		const parentMarked = node.parent === null ? false : out.has(node.parent);
		const own = node.id !== null && node.id !== undefined && marked.has(node.id);
		if (own || parentMarked || (i === 0 && focusCovered)) out.add(i);
	});
	return out;
}
