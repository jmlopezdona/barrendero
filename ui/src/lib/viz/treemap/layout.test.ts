import { describe, expect, it } from 'vitest';
import { MIN_FRACTION, MockTree, TREE_FIXTURES } from '#lib/ipc/mock-tree.ts';
import type { View, ViewNode } from '#lib/ipc/types.ts';
import { childrenOf, insideOf, labelOf, layoutTreemap, METRICS, squarify } from './layout.ts';

const W = 990;
const H = 580;
const mac = new MockTree(TREE_FIXTURES.macos);
const edge = new MockTree(TREE_FIXTURES['edge-cases']);
const viewOf = (tree: MockTree, focus = tree.root, depth = 4): View =>
	tree.view(focus, depth, MIN_FRACTION);
const idOf = (tree: MockTree, name: string, from = tree.root, depth = 2) =>
	viewOf(tree, from, depth).nodes.find((n) => n.name === name)!.id!;
const find = (view: View, name: string) => view.nodes.findIndex((n) => n.name === name);
const area = (r: { w: number; h: number }) => r.w * r.h;
/**
 * Where a folder's children are laid out (D5): from one `gap` into its inside, each box with the
 * `gap` after it, so the last one ends one `gap` before the edge.
 */
const room = (r: { w: number; h: number }) => (r.w - METRICS.gap) * (r.h - METRICS.gap);

/** A random view (level by level, siblings biggest first), from a fixed seed. */
function randomView(seed: number): View {
	let s = seed;
	const rnd = () => (s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
	const nodes: ViewNode[] = [];
	const node = (parent: number | null, level: number, bytes: number): ViewNode => ({
		id: nodes.length,
		parent,
		level,
		offset: 0,
		width: 0,
		name: `n${nodes.length}`,
		bytes,
		kind: 'docs',
		isFile: false,
		hasChildren: true,
		unreadable: false,
		protected: false,
		other: false
	});
	nodes.push(node(null, 0, 1e12));
	let levelStart = 0;
	for (let level = 1; level < 4; level++) {
		const levelEnd = nodes.length;
		for (let p = levelStart; p < levelEnd; p++) {
			const count = Math.floor(rnd() * 7);
			let left = nodes[p].bytes * (0.6 + rnd() * 0.4);
			const sizes: number[] = [];
			for (let i = 0; i < count && left > 0; i++) {
				const b = i === count - 1 ? left : left * (0.2 + rnd() * 0.6);
				sizes.push(b);
				left -= b;
			}
			sizes.sort((a, b) => b - a).forEach((b) => nodes.push(node(p, level, b)));
		}
		levelStart = levelEnd;
	}
	return { nodes, ancestors: [{ id: 0, name: 'n0' }], generation: 0 } as unknown as View;
}

describe('METRICS', () => {
	it('are the tokens of the validated design', () => {
		expect(METRICS).toEqual({
			header: 20,
			pad: 3,
			gap: 3,
			nestMin: 48,
			drawMin: 4,
			labelMin: 64,
			labelLine: 28,
			labelLines: 44
		});
	});
});

describe('squarify', () => {
	it('fills the box with areas proportional to the values', () => {
		const boxes = squarify([600, 300, 100], { x: 0, y: 0, w: 40, h: 25 });
		expect(boxes.map(area).map((a) => Math.round(a))).toEqual([600, 300, 100]);
		for (const b of boxes) {
			expect(b.x).toBeGreaterThanOrEqual(-1e-9);
			expect(b.x + b.w).toBeLessThanOrEqual(40 + 1e-9);
			expect(b.y + b.h).toBeLessThanOrEqual(25 + 1e-9);
		}
	});

	it('keeps the rectangles closer to squares than slicing would', () => {
		const values = [500, 433, 250, 120, 100, 60, 30];
		const ratio = (b: { w: number; h: number }) => Math.max(b.w / b.h, b.h / b.w);
		const boxes = squarify(values, { x: 0, y: 0, w: 60, h: 25 });
		const sliced = values.map((v) => ({ w: v / 25, h: 25 }));
		expect(Math.max(...boxes.map(ratio))).toBeLessThan(Math.max(...sliced.map(ratio)));
	});
});

describe('layoutTreemap', () => {
	const view = viewOf(mac);
	const rects = layoutTreemap(view, W, H, METRICS);

	it('gives the focus the whole area, with a header', () => {
		expect(rects[0]).toMatchObject({ x: 0, y: 0, w: W, h: H, nested: true, drawn: true });
		expect(rects).toHaveLength(view.nodes.length);
	});

	it('puts the biggest child at the top left, with an area proportional to its size', () => {
		const users = rects[find(view, 'Users')];
		const inside = insideOf(rects[0], METRICS);
		expect(users.x).toBeCloseTo(inside.x + METRICS.gap);
		expect(users.y).toBeCloseTo(inside.y + METRICS.gap);
		const share = view.nodes[find(view, 'Users')].bytes / view.nodes[0].bytes;
		const withGap = (users.w + METRICS.gap) * (users.h + METRICS.gap);
		expect(withGap / room(inside)).toBeCloseTo(share, 3);
	});

	it('leaves the part the view left out empty', () => {
		const kids = childrenOf(view);
		for (const r of rects) {
			if (!r.nested || !r.drawn) continue;
			const inside = room(insideOf(r, METRICS));
			const used = kids[r.index]
				.filter((c) => rects[c].drawn)
				.reduce((a, c) => a + (rects[c].w + METRICS.gap) * (rects[c].h + METRICS.gap), 0);
			const shown = kids[r.index].reduce((a, c) => a + view.nodes[c].bytes, 0) / r.node.bytes;
			expect(used / inside).toBeLessThanOrEqual(shown + 1e-6);
		}
	});

	it('gives a single child the whole inside, one gap in on the four sides', () => {
		const one = viewOf(edge, idOf(edge, 'Una sola carpeta'));
		const r = layoutTreemap(one, W, H, METRICS);
		const inside = insideOf(r[0], METRICS);
		const g = METRICS.gap;
		expect(r[1]).toMatchObject({ x: inside.x + g, y: inside.y + g, drawn: true });
		expect(r[1].w).toBeCloseTo(inside.w - 2 * g);
		expect(r[1].h).toBeCloseTo(inside.h - 2 * g);
	});

	it('leaves one gap around the children on the four sides of a folder (fix-crisp-map-edges, D5)', () => {
		const kids = childrenOf(view);
		let checked = 0;
		for (const r of rects) {
			if (!r.nested || !r.drawn) continue;
			const inside = insideOf(r, METRICS);
			const drawn = kids[r.index].filter((c) => rects[c].drawn).map((c) => rects[c]);
			if (drawn.length === 0) continue;
			const g = METRICS.gap;
			// Every child keeps one gap from the four edges of the inside.
			for (const c of drawn) {
				expect(c.x).toBeGreaterThanOrEqual(inside.x + g - 1e-6);
				expect(c.y).toBeGreaterThanOrEqual(inside.y + g - 1e-6);
				expect(c.x + c.w).toBeLessThanOrEqual(inside.x + inside.w - g + 1e-6);
				expect(c.y + c.h).toBeLessThanOrEqual(inside.y + inside.h - g + 1e-6);
			}
			expect(Math.min(...drawn.map((c) => c.x))).toBeCloseTo(inside.x + g, 6);
			expect(Math.min(...drawn.map((c) => c.y))).toBeCloseTo(inside.y + g, 6);
			// With nothing left out, the children reach one gap before the right and bottom edges.
			const shown = kids[r.index].reduce((a, c) => a + view.nodes[c].bytes, 0) / r.node.bytes;
			if (shown < 1 - 1e-9 || drawn.length < kids[r.index].length) continue;
			expect(Math.max(...drawn.map((c) => c.x + c.w))).toBeCloseTo(inside.x + inside.w - g, 6);
			expect(Math.max(...drawn.map((c) => c.y + c.h))).toBeCloseTo(inside.y + inside.h - g, 6);
			checked++;
		}
		expect(checked).toBeGreaterThan(0);
	});

	it('keeps siblings one gap apart', () => {
		const two = layoutTreemap(view, W, H, METRICS);
		const kids = childrenOf(view)[0]
			.map((c) => two[c])
			.filter((r) => r.drawn);
		const touching = kids.flatMap((a) =>
			kids.filter(
				(b) =>
					b !== a &&
					Math.abs(b.x - (a.x + a.w + METRICS.gap)) < 1e-6 &&
					b.y < a.y + a.h &&
					a.y < b.y + b.h
			)
		);
		expect(touching.length).toBeGreaterThan(0);
	});

	it('shows only the focus of a folder with 2,000 small children', () => {
		const miles = viewOf(edge, idOf(edge, 'Miles de carpetas'));
		const r = layoutTreemap(miles, W, H, METRICS);
		expect(r).toHaveLength(1);
		expect(r[0]).toMatchObject({ nested: true, drawn: true });
	});

	it('draws a folder flat, without its children, when its inside is too small', () => {
		const small = layoutTreemap(view, 300, 120, METRICS);
		const kids = childrenOf(view);
		const flat = small.filter((r) => r.drawn && r.index > 0 && !r.nested && kids[r.index].length);
		expect(flat.length).toBeGreaterThan(0);
		for (const r of flat) {
			const inside = insideOf(r, METRICS);
			expect(Math.min(inside.w, inside.h)).toBeLessThan(METRICS.nestMin);
			const below = (i: number): number[] => kids[i].flatMap((c) => [c, ...below(c)]);
			for (const d of below(r.index)) expect(small[d].drawn).toBe(false);
		}
	});

	it('draws a folder flat when its header has no room for the name', () => {
		const kids = childrenOf(view);
		const narrow = { ...METRICS, labelMin: W };
		const r = layoutTreemap(view, W, H, narrow);
		expect(r[0].nested).toBe(true);
		for (const x of r.slice(1)) expect(x.nested).toBe(false);
		for (const x of layoutTreemap(view, W, H, METRICS)) {
			if (x.index > 0 && x.nested) expect(x.w).toBeGreaterThanOrEqual(METRICS.labelMin);
		}
		expect(rects.some((x) => x.index > 0 && x.nested && kids[x.index].length)).toBe(true);
	});

	it('does not draw rectangles smaller than the minimum', () => {
		for (const r of layoutTreemap(view, 400, 200, METRICS)) {
			if (r.drawn) expect(Math.min(r.w, r.h)).toBeGreaterThanOrEqual(METRICS.drawMin);
		}
	});

	it('keeps the rectangles of a view reasonably square', () => {
		const big = rects.filter((r) => r.drawn && r.index > 0 && r.w > 20 && r.h > 20);
		const ratios = big.map((r) => Math.max(r.w / r.h, r.h / r.w));
		expect(ratios.reduce((a, b) => a + b, 0) / ratios.length).toBeLessThan(3);
	});

	it('never puts a rectangle outside its parent or over a sibling', () => {
		for (let seed = 1; seed <= 40; seed++) {
			const v = randomView(seed);
			const r = layoutTreemap(v, 800, 500, METRICS);
			const kids = childrenOf(v);
			for (const p of r) {
				if (!p.drawn) continue;
				const inside = insideOf(p, METRICS);
				const drawn = kids[p.index].filter((c) => r[c].drawn).map((c) => r[c]);
				for (const c of drawn) {
					expect(c.x).toBeGreaterThanOrEqual(inside.x - 1e-6);
					expect(c.y).toBeGreaterThanOrEqual(inside.y - 1e-6);
					expect(c.x + c.w).toBeLessThanOrEqual(inside.x + inside.w + 1e-6);
					expect(c.y + c.h).toBeLessThanOrEqual(inside.y + inside.h + 1e-6);
				}
				for (let i = 0; i < drawn.length; i++) {
					for (let j = i + 1; j < drawn.length; j++) {
						const a = drawn[i];
						const b = drawn[j];
						const apart =
							a.x + a.w <= b.x + 1e-6 ||
							b.x + b.w <= a.x + 1e-6 ||
							a.y + a.h <= b.y + 1e-6 ||
							b.y + b.h <= a.y + 1e-6;
						expect(apart).toBe(true);
					}
				}
			}
		}
	});
});

describe('labelOf', () => {
	const box = (w: number, h: number, nested = false) => ({ x: 0, y: 0, w, h, nested });

	it('gives a nested folder a header line when it is wide enough', () => {
		expect(labelOf(box(64, 30, true), METRICS)).toBe('header');
		expect(labelOf(box(63, 300, true), METRICS)).toBe('none');
	});

	it('gives a leaf two lines, one or none, by its height', () => {
		expect(labelOf(box(100, 44), METRICS)).toBe('two');
		expect(labelOf(box(100, 43), METRICS)).toBe('one');
		expect(labelOf(box(100, 28), METRICS)).toBe('one');
		expect(labelOf(box(100, 27), METRICS)).toBe('none');
		expect(labelOf(box(60, 100), METRICS)).toBe('none');
	});
});
