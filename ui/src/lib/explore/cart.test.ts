import { describe, expect, it } from 'vitest';
import { MIN_FRACTION, MockTree, TREE_FIXTURES } from '#lib/ipc/mock-tree.ts';
import type { NodeId, View } from '#lib/ipc/types.ts';
import {
	EMPTY_CART,
	blockMarkTarget,
	chainOfBlock,
	chainOfChild,
	coveringMark,
	ids,
	markReason,
	markedBlocks,
	remove,
	toggle,
	total,
	type Cart,
	type MarkTarget
} from './cart.ts';

const mac = new MockTree(TREE_FIXTURES.macos);
const win = new MockTree(TREE_FIXTURES.windows);
const viewOf = (tree: MockTree, focus = tree.root) => tree.view(focus, 4, MIN_FRACTION);
const indexOf = (view: View, name: string) => view.nodes.findIndex((n) => n.name === name);
const idOf = (view: View, name: string) => view.nodes[indexOf(view, name)].id!;

function walk(tree: MockTree, ...names: string[]): View {
	let view = viewOf(tree);
	for (const name of names) view = viewOf(tree, idOf(view, name));
	return view;
}

/** The target of child `name` of the focus, as a row of the list gives it. */
function rowTarget(tree: MockTree, view: View, name: string): MarkTarget {
	const item = tree.children(view.focus, 200).items.find((i) => i.name === name)!;
	return { ...item, chain: chainOfChild(view) };
}

/** Walks up the real tree: the ids from the root to the parent of `id`. */
function realChain(tree: MockTree, view: View, index: number): NodeId[] {
	const path = tree.path(view.nodes[index].id!).slice(tree.path(tree.root).length);
	const parts = path.split(/[\\/]/).filter(Boolean);
	let at = tree.root;
	const chain: NodeId[] = [at];
	for (const part of parts.slice(0, -1)) {
		at = tree.children(at, 1000).items.find((i) => i.name === part)!.id;
		chain.push(at);
	}
	return chain;
}

const lib = walk(mac, 'Users', 'jomalopez', 'Library');

describe('chains', () => {
	it('gives a row the chain from the root to the focus', () => {
		expect(chainOfChild(lib)).toEqual(lib.ancestors.map((a) => a.id));
	});

	it('gives every block of macOS and Windows views the chain of its ancestors', () => {
		for (const [tree, view] of [
			[mac, viewOf(mac)],
			[mac, lib],
			[win, walk(win, 'Users', 'jomalopez')]
		] as const) {
			view.nodes.forEach((node, i) => {
				if (node.other || i === 0) return;
				expect(chainOfBlock(view, i)).toEqual(realChain(tree, view, i));
			});
		}
	});

	it('gives the focus block the chain above it', () => {
		expect(chainOfBlock(lib, 0)).toEqual(lib.ancestors.slice(0, -1).map((a) => a.id));
		expect(chainOfBlock(viewOf(mac), 0)).toEqual([]);
	});
});

describe('marking', () => {
	const developer = blockMarkTarget(lib, indexOf(lib, 'Developer'));
	const derived = blockMarkTarget(lib, indexOf(lib, 'DerivedData'));
	const caches = rowTarget(mac, lib, 'Caches');

	it('marks and unmarks', () => {
		const one = toggle(EMPTY_CART, caches);
		expect(ids(one)).toEqual([caches.id]);
		expect(total(one)).toBe(caches.bytes);
		expect(toggle(one, caches)).toEqual(EMPTY_CART);
	});

	it('keeps the marking order', () => {
		const cart = toggle(toggle(EMPTY_CART, caches), developer);
		expect(cart.marks.map((m) => m.name)).toEqual(['Caches', 'Developer']);
		expect(total(cart)).toBe(caches.bytes + developer.bytes);
	});

	it('unmarks the descendants of a folder it marks', () => {
		const cart = toggle(toggle(EMPTY_CART, derived), developer);
		expect(cart.marks.map((m) => m.name)).toEqual(['Developer']);
		expect(total(cart)).toBe(developer.bytes);
	});

	it('does not mark what is inside a marked folder, nor unmark it by itself', () => {
		const cart = toggle(EMPTY_CART, developer);
		expect(markReason(cart, derived)).toBe('inside');
		expect(toggle(cart, derived)).toBe(cart);
		expect(coveringMark(cart, derived.chain, derived.id)?.name).toBe('Developer');
		const inside = walk(mac, 'Users', 'jomalopez', 'Library', 'Developer');
		expect(markReason(cart, rowTarget(mac, inside, 'CoreSimulator'))).toBe('inside');
	});

	it('refuses protected items, in macOS and in Windows', () => {
		const root = viewOf(mac);
		const system = blockMarkTarget(root, indexOf(root, 'System'));
		expect(markReason(EMPTY_CART, system)).toBe('protected');
		expect(toggle(EMPTY_CART, system)).toBe(EMPTY_CART);
		expect(markReason(EMPTY_CART, rowTarget(mac, lib, 'Caches'))).toBeUndefined();
		const home = walk(mac, 'Users', 'jomalopez');
		expect(markReason(EMPTY_CART, rowTarget(mac, home, 'Library'))).toBe('protected');
		const c = viewOf(win);
		expect(markReason(EMPTY_CART, rowTarget(win, c, 'pagefile.sys'))).toBe('protected');
		expect(markReason(EMPTY_CART, blockMarkTarget(c, 0))).toBe('protected');
	});

	it('refuses the loose files', () => {
		const loose = lib.nodes.findIndex((n) => n.other);
		expect(markReason(EMPTY_CART, blockMarkTarget(lib, loose))).toBe('loose');
		expect(toggle(EMPTY_CART, blockMarkTarget(lib, loose))).toBe(EMPTY_CART);
	});

	it('removes one mark', () => {
		const cart = toggle(toggle(EMPTY_CART, caches), developer);
		expect(remove(cart, caches.id!).marks.map((m) => m.name)).toEqual(['Developer']);
	});

	it('never keeps a mark inside another one after any sequence of toggles', () => {
		const targets = lib.nodes
			.map((_, i) => blockMarkTarget(lib, i))
			.filter((t) => markReason(EMPTY_CART, t) === undefined);
		let seed = 7;
		const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
		let cart: Cart = EMPTY_CART;
		for (let step = 0; step < 500; step++) {
			cart = toggle(cart, targets[Math.floor(random() * targets.length)]);
			const marked = new Set(ids(cart));
			for (const mark of cart.marks) {
				expect(mark.chain.some((id) => marked.has(id))).toBe(false);
			}
			expect(marked.size).toBe(cart.marks.length);
		}
	});
});

describe('marked blocks', () => {
	it('stripes a marked block and everything under it', () => {
		const cart = toggle(EMPTY_CART, blockMarkTarget(lib, indexOf(lib, 'Developer')));
		const striped = markedBlocks(cart, lib);
		for (const name of ['Developer', 'DerivedData', 'CoreSimulator']) {
			expect(striped.has(indexOf(lib, name))).toBe(true);
		}
		expect(striped.has(indexOf(lib, 'Application Support'))).toBe(false);
		expect(striped.has(0)).toBe(false);
	});

	it('stripes the whole view when the focus is inside a marked folder', () => {
		const cart = toggle(EMPTY_CART, blockMarkTarget(lib, indexOf(lib, 'Developer')));
		const inside = walk(mac, 'Users', 'jomalopez', 'Library', 'Developer');
		expect(markedBlocks(cart, inside).size).toBe(inside.nodes.length);
	});

	it('is empty without marks', () => {
		expect(markedBlocks(EMPTY_CART, lib).size).toBe(0);
	});
});
