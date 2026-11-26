import { describe, expect, it } from 'vitest';
import { MIN_FRACTION, MockTree, TREE_FIXTURES } from '#lib/ipc/mock-tree.ts';
import type { View } from '#lib/ipc/types.ts';
import { blockAt, hitIndex } from './hit.ts';
import { canEnter, keyAction } from './keys.ts';
import { geosOf, icicleHeight, keysOf, rowRanges, toPx, type Rows } from './layout.ts';
import { cubicBezier, frameAt, transition } from './tween.ts';

const ROWS: Rows = { heights: [48, 76, 66, 58, 52], gap: 3 };
const WIDTH = 1000;
const mac = new MockTree(TREE_FIXTURES.macos);
const edge = new MockTree(TREE_FIXTURES['edge-cases']);
const viewOf = (tree: MockTree, focus = tree.root, depth = 4): View =>
	tree.view(focus, depth, MIN_FRACTION);
const find = (view: View, name: string) => view.nodes.findIndex((n) => n.name === name);
const px = (view: View) => toPx(geosOf(view), WIDTH, ROWS, 64, 40);

describe('layout', () => {
	const view = viewOf(mac);
	const blocks = px(view);

	it('puts the focus over the whole width in the top row', () => {
		expect(blocks[0]).toMatchObject({ px: 0, py: 0, fw: WIDTH, pw: WIDTH - 3, ph: 48 });
	});

	it('places children inside their parent, one after the other, below it', () => {
		for (const b of blocks.slice(1)) {
			const parent = blocks[b.node.parent!];
			expect(b.px).toBeGreaterThanOrEqual(parent.px - 1e-6);
			expect(b.px + b.fw).toBeLessThanOrEqual(parent.px + parent.fw + 1e-6);
			expect(b.py).toBe(parent.py + parent.ph + 3);
		}
		const users = blocks[find(view, 'Users')];
		expect(users.px).toBe(0);
		expect(users.fw / WIDTH).toBeCloseTo(view.nodes[find(view, 'Users')].width);
	});

	it('labels only blocks at least as wide as the minimum, and pads only wide enough ones', () => {
		for (const b of blocks) {
			expect(b.showLabel).toBe(b.pw >= 64);
			expect(b.padded).toBe(b.pw >= 40);
		}
		expect(blocks.some((b) => !b.showLabel)).toBe(true);
	});

	it('has the height of its rows', () => {
		expect(icicleHeight(4, ROWS)).toBe(48 + 76 + 66 + 58 + 3 * 3);
	});

	it('a folder with one child gives it the whole second row', () => {
		const one = viewOf(
			edge,
			edge.view(edge.root, 2, MIN_FRACTION).nodes.find((n) => n.name === 'Una sola carpeta')!.id!
		);
		const b = px(one);
		expect(b).toHaveLength(2);
		expect(b[1]).toMatchObject({ px: 0, fw: WIDTH, level: 1 });
	});

	it('a folder with 2,000 small children shows only the focus', () => {
		const id = edge
			.view(edge.root, 2, MIN_FRACTION)
			.nodes.find((n) => n.name === 'Miles de carpetas')!.id!;
		expect(px(viewOf(edge, id))).toHaveLength(1);
	});

	it('loose files are keyed by their folder', () => {
		const keys = keysOf(view);
		view.nodes.forEach((n, i) => {
			if (n.other) expect(keys[i]).toBe(`other:${keys[n.parent!]}`);
			else expect(keys[i]).toBe(String(n.id));
		});
	});

	it('row ranges cover each row once', () => {
		const ranges = rowRanges(blocks);
		expect(ranges).toHaveLength(4);
		expect(ranges[0]).toEqual({ start: 0, end: 1 });
		expect(ranges.at(-1)!.end).toBe(blocks.length);
	});
});

describe('hit', () => {
	const view = viewOf(mac);
	const blocks = px(view);
	const index = hitIndex(blocks);

	it('finds the block under a point like a linear search', () => {
		for (const v of [view, viewOf(edge), viewOf(mac, view.nodes[1].id!)]) {
			const all = px(v);
			const idx = hitIndex(all);
			for (let x = 0; x < WIDTH; x += 7) {
				for (let y = 0; y < icicleHeight(4, ROWS); y += 5) {
					const linear = all.find(
						(b) => x >= b.px && x < b.px + b.fw && y >= b.py && y < b.py + b.ph
					);
					expect(blockAt(idx, x, y)?.key).toBe(linear?.key);
				}
			}
		}
	});

	it('finds the same blocks in the root view', () => {
		for (let x = 0; x < WIDTH; x += 7) {
			for (let y = 0; y < icicleHeight(4, ROWS); y += 5) {
				const linear = blocks.find(
					(b) => x >= b.px && x < b.px + b.fw && y >= b.py && y < b.py + b.ph
				);
				expect(blockAt(index, x, y)?.key).toBe(linear?.key);
			}
		}
	});

	it('returns nothing between rows, in gaps and outside', () => {
		expect(blockAt(index, 10, 49)).toBeUndefined();
		expect(blockAt(index, -1, 10)).toBeUndefined();
		expect(blockAt(index, 10, 999)).toBeUndefined();
		expect(blockAt(index, 10, 10)?.node.level).toBe(0);
	});
});

describe('tween', () => {
	const root = viewOf(mac);
	const usersId = root.nodes[find(root, 'Users')].id!;
	const users = viewOf(mac, usersId);
	const near = (a: number, b: number) => expect(a).toBeCloseTo(b, 9);

	it('entering: starts as the old view and ends as the new one', () => {
		const tr = transition(root, users);
		const start = frameAt(tr, 0);
		const end = frameAt(tr, 1);
		const oldGeo = new Map(geosOf(root).map((g) => [g.key, g]));
		const newGeo = new Map(geosOf(users).map((g) => [g.key, g]));
		for (const g of start) {
			const before = oldGeo.get(g.key);
			if (before) {
				near(g.x, before.x);
				near(g.w, before.w);
				near(g.level, before.level);
				expect(g.alpha).toBe(1);
			} else expect(g.alpha).toBe(0);
		}
		for (const g of end) {
			const after = newGeo.get(g.key);
			if (after) {
				near(g.x, after.x);
				near(g.w, after.w);
				near(g.level, after.level);
				expect(g.alpha).toBe(1);
			} else expect(g.alpha).toBe(0);
		}
	});

	it('entering: the old focus leaves upwards and wider than the view', () => {
		const end = frameAt(transition(root, users), 1);
		const oldRoot = end.find((g) => g.key === String(root.focus))!;
		expect(oldRoot.level).toBe(-1);
		expect(oldRoot.w).toBeGreaterThan(1);
	});

	it('going up: the old focus ends where it is in the new view', () => {
		const tr = transition(users, root);
		const usersEnd = frameAt(tr, 1).find((g) => g.key === String(usersId))!;
		const usersInRoot = root.nodes[find(root, 'Users')];
		near(usersEnd.x, usersInRoot.offset);
		near(usersEnd.level, 1);
		const usersStart = frameAt(tr, 0).find((g) => g.key === String(usersId))!;
		near(usersStart.x, 0);
		near(usersStart.w, 1);
		near(usersStart.level, 0);
	});

	it('cross-fades views that share no block', () => {
		const down = (from: number, name: string) =>
			edge.view(from, 5, MIN_FRACTION).nodes.find((n) => n.name === name)!.id!;
		const far = viewOf(edge, down(down(edge.root, 'nivel-3'), 'nivel-7'));
		const tr = transition(far, viewOf(edge));
		const mid = frameAt(tr, 0.5);
		expect(mid.every((g) => g.alpha === 0.5 || g.alpha === 1)).toBe(true);
	});

	it('eases like cubic-bezier(.2,.8,.2,1)', () => {
		const ease = cubicBezier(0.2, 0.8, 0.2, 1);
		expect(ease(0)).toBe(0);
		expect(ease(1)).toBe(1);
		expect(ease(0.5)).toBeGreaterThan(0.85);
		expect(ease(0.1)).toBeGreaterThan(0.1);
		for (let t = 0.05; t < 1; t += 0.05) expect(ease(t)).toBeGreaterThan(ease(t - 0.05));
	});
});

describe('keys', () => {
	const view = viewOf(mac);
	const users = find(view, 'Users');

	it('→ and ← move along the row without leaving it', () => {
		expect(keyAction(view, users, 'ArrowRight')).toEqual({
			type: 'select',
			index: find(view, 'Applications')
		});
		expect(keyAction(view, users, 'ArrowLeft')).toBeNull();
		expect(keyAction(view, 0, 'ArrowRight')).toBeNull();
	});

	it('↓ goes to the first child, ↑ to the parent', () => {
		expect(keyAction(view, users, 'ArrowDown')).toEqual({
			type: 'select',
			index: find(view, 'jomalopez')
		});
		expect(keyAction(view, users, 'ArrowUp')).toEqual({ type: 'select', index: 0 });
		expect(keyAction(view, 0, 'ArrowUp')).toBeNull();
	});

	it('Enter enters folders with something inside, never files or loose files', () => {
		expect(keyAction(view, users, 'Enter')).toEqual({ type: 'enter', id: view.nodes[users].id });
		expect(keyAction(view, 0, 'Enter')).toBeNull();
		const downloads = viewOf(mac, view.nodes[find(view, 'jomalopez')].id!).nodes.find(
			(n) => n.name === 'Downloads'
		)!.id!;
		const dl = viewOf(mac, downloads);
		const film = dl.nodes.findIndex((n) => n.isFile);
		const loose = dl.nodes.findIndex((n) => n.other);
		expect(canEnter(dl, film)).toBe(false);
		expect(keyAction(dl, film, 'Enter')).toBeNull();
		expect(loose).toBeGreaterThan(0);
		expect(keyAction(dl, loose, 'Enter')).toBeNull();
	});

	it('Backspace goes up, except at the root', () => {
		expect(keyAction(view, users, 'Backspace')).toBeNull();
		const inner = viewOf(mac, view.nodes[users].id!);
		expect(keyAction(inner, 0, 'Backspace')).toEqual({ type: 'up' });
		// ⌘⌫ is the shortcut to review and delete (add-deletion-dialog), not «go up».
		expect(keyAction(inner, 0, 'Backspace', true)).toBeNull();
	});

	it('Espacio asks to mark the active block, whatever it is (add-deletion-cart)', () => {
		expect(keyAction(view, users, ' ')).toEqual({ type: 'mark', index: users });
		expect(keyAction(view, 0, ' ')).toEqual({ type: 'mark', index: 0 });
	});

	it('other keys do nothing', () => {
		expect(keyAction(view, users, 'a')).toBeNull();
	});
});
