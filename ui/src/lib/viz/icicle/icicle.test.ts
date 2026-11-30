import { describe, expect, it } from 'vitest';
import { MIN_FRACTION, MockTree, TREE_FIXTURES } from '#lib/ipc/mock-tree.ts';
import type { View } from '#lib/ipc/types.ts';
import { blockAt, hitIndex } from './hit.ts';
import { canEnter, keyAction } from './keys.ts';
import {
	geosOf,
	icicleRows,
	keysOf,
	lerpRows,
	rowRanges,
	rowTop,
	shownAncestor,
	toPx,
	trimView,
	type RowMetrics,
	type Rows
} from './layout.ts';
import { cubicBezier, frameAt, transition } from './tween.ts';

const ROWS: Rows = { heights: [48, 76, 66, 58, 52], gap: 3 };
/** Height of the first 4 rows of `ROWS`. */
const HEIGHT_4 = 48 + 76 + 66 + 58 + 3 * 3;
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
		expect(rowTop(4, ROWS) - 3).toBe(HEIGHT_4);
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
				for (let y = 0; y < HEIGHT_4; y += 5) {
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
			for (let y = 0; y < HEIGHT_4; y += 5) {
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

describe('rows (adapt-icicle-depth)', () => {
	const M: RowMetrics = { top: 48, weights: [76, 66, 58, 52], min: 44, gap: 3, labelMin: 64 };
	const sum = (r: Rows) => r.heights.reduce((a, h) => a + h, 0) + (r.heights.length - 1) * r.gap;
	const deep = viewOf(mac, mac.root, 8);
	/** A chain of `levels` folders, each one the whole width of the one above. */
	const chain = (levels: number): View => {
		const base = deep.nodes[0];
		return {
			...deep,
			nodes: Array.from({ length: levels }, (_, level) => ({
				...base,
				id: level + 1,
				name: `n${level}`,
				level,
				parent: level === 0 ? null : level - 1,
				offset: 0,
				width: 1
			}))
		};
	};

	it('shows more than 4 rows of the root when there is room and names fit', () => {
		const rows = icicleRows(deep, WIDTH, 600, undefined, M);
		expect(rows.heights.length).toBeGreaterThan(4);
		expect(sum(rows)).toBeCloseTo(600);
	});

	it('keeps the focus row and shares the rest by the weights', () => {
		const rows = icicleRows(chain(5), WIDTH, 600, undefined, M);
		expect(rows.heights[0]).toBe(48);
		expect(rows.heights.length).toBe(5);
		expect(rows.heights[1] / rows.heights[2]).toBeCloseTo(76 / 66);
		expect(rows.heights[3] / rows.heights[4]).toBeCloseTo(58 / 52);
		expect(sum(rows)).toBeCloseTo(600);
	});

	it('repeats the last weight below the fifth row', () => {
		const rows = icicleRows(chain(8), WIDTH, 900, undefined, M);
		expect(rows.heights.length).toBe(8);
		expect(rows.heights[5]).toBeCloseTo(rows.heights[7]);
		expect(rows.heights[4]).toBeCloseTo(rows.heights[7]);
	});

	it('leaves out the rows whose blocks are all too narrow for a name', () => {
		const narrow = chain(6);
		const nodes = narrow.nodes.map((n) => (n.level >= 3 ? { ...n, width: 0.05 } : n));
		const rows = icicleRows({ ...narrow, nodes }, WIDTH, 600, undefined, M);
		expect(rows.heights.length).toBe(3);
		expect(sum(rows)).toBeCloseTo(600);
	});

	it('keeps the row of the selected block even without names', () => {
		const narrow = chain(6);
		const nodes = narrow.nodes.map((n) => (n.level >= 3 ? { ...n, width: 0.05 } : n));
		const rows = icicleRows({ ...narrow, nodes }, WIDTH, 600, 4, M);
		expect(rows.heights.length).toBe(5);
	});

	it('a folder with 2,000 small children has only the focus row', () => {
		const many = viewOf(
			edge,
			edge.view(edge.root, 2, MIN_FRACTION).nodes.find((n) => n.name === 'Miles de carpetas')!.id!,
			8
		);
		expect(many.nodes).toHaveLength(1);
		expect(icicleRows(many, WIDTH, 600, undefined, M).heights).toEqual([48]);
	});

	it('a folder with one child gives it the rest of the height', () => {
		const rows = icicleRows(chain(2), WIDTH, 400, undefined, M);
		expect(rows.heights).toEqual([48, 400 - 48 - 3]);
	});

	it('shows fewer rows when the height is short, never one under the minimum', () => {
		for (const height of [0, 60, 140, 240, 320, 480]) {
			const rows = icicleRows(chain(8), WIDTH, height, 7, M);
			const fit = 1 + Math.max(0, Math.floor((height - 48) / 47));
			expect(rows.heights.length).toBe(Math.min(8, fit));
			for (const h of rows.heights.slice(1)) expect(h).toBeGreaterThanOrEqual(44);
		}
		expect(icicleRows(chain(8), WIDTH, 320, undefined, M).heights.length).toBe(6);
	});

	it('trims a view to its first rows, keeping the indices', () => {
		const trimmed = trimView(deep, 3);
		expect(trimmed.nodes.every((n) => n.level < 3)).toBe(true);
		expect(trimmed.nodes).toEqual(deep.nodes.slice(0, trimmed.nodes.length));
		expect(deep.nodes.slice(trimmed.nodes.length).every((n) => n.level >= 3)).toBe(true);
		expect(trimView(deep, 8)).toBe(deep);
	});

	it('takes a block out of hidden rows to its ancestor in the last shown row', () => {
		const c = chain(8);
		expect(shownAncestor(c, 7, 6)).toBe(5);
		expect(shownAncestor(c, 3, 6)).toBe(3);
		expect(shownAncestor(c, 7, 1)).toBe(0);
	});

	it('animates between two tables of rows without changing the height', () => {
		const from = icicleRows(chain(5), WIDTH, 600, undefined, M);
		const to = icicleRows(chain(3), WIDTH, 600, undefined, M);
		const total = (r: Rows) => rowTop(r.heights.length, r) - (r.gaps?.[r.heights.length] ?? r.gap);
		expect(lerpRows(from, to, 0).heights).toEqual(from.heights);
		expect(lerpRows(from, to, 1).heights.slice(0, 3)).toEqual(to.heights);
		expect(lerpRows(from, to, 1).heights.slice(3)).toEqual([0, 0]);
		for (const t of [0, 0.25, 0.5, 0.75, 1]) {
			const r = lerpRows(from, to, t);
			for (const h of r.heights) expect(h).toBeGreaterThanOrEqual(0);
			for (let row = 1; row < r.heights.length; row++) {
				expect(rowTop(row, r)).toBeGreaterThanOrEqual(rowTop(row - 1, r) + r.heights[row - 1]);
			}
			expect(total(r)).toBeCloseTo(600);
		}
	});
});
