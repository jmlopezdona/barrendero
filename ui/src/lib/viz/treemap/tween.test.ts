import { describe, expect, it } from 'vitest';
import { MIN_FRACTION, MockTree, TREE_FIXTURES } from '#lib/ipc/mock-tree.ts';
import type { View } from '#lib/ipc/types.ts';
import { layoutTreemap, METRICS, type Rect } from './layout.ts';
import { frameAt, transition } from './tween.ts';

const W = 990;
const H = 580;
const mac = new MockTree(TREE_FIXTURES.macos);
const viewOf = (focus: number): View => mac.view(focus, 4, MIN_FRACTION);
const layout = (v: View) => layoutTreemap(v, W, H, METRICS);
const root = viewOf(mac.root);
const usersId = root.nodes.find((n) => n.name === 'Users')!.id!;
const users = viewOf(usersId);
const inside = (r: Rect, box: Rect) =>
	r.x >= box.x - 1e-6 &&
	r.y >= box.y - 1e-6 &&
	r.x + r.w <= box.x + box.w + 1e-6 &&
	r.y + r.h <= box.y + box.h + 1e-6;
const strip = (rects: Rect[]) =>
	rects.map(({ key, x, y, w, h, alpha }) => ({ key, x, y, w, h, alpha }));

describe('transition', () => {
	const before = layout(root);
	const after = layout(users);
	const usersBefore = before.find((r) => r.key === String(usersId))!;

	it('entering: the new blocks start inside the old rectangle of the new focus', () => {
		const tr = transition(before, after);
		const start = frameAt(tr, 0);
		for (const r of start) {
			if (after.some((a) => a.key === r.key)) expect(inside(r, usersBefore)).toBe(true);
		}
		expect(start.find((r) => r.key === String(usersId))).toMatchObject({
			x: usersBefore.x,
			y: usersBefore.y,
			w: usersBefore.w,
			h: usersBefore.h
		});
	});

	it('ends on the new layout, with what left faded out', () => {
		const tr = transition(before, after);
		const end = frameAt(tr, 1);
		const staying = end.filter((r) => r.alpha > 0);
		expect(strip(staying)).toEqual(strip(after.filter((r) => r.drawn)));
		const leaving = end.filter((r) => r.alpha === 0);
		expect(leaving.length).toBeGreaterThan(0);
		for (const r of leaving) expect(r.index).toBe(-1);
	});

	it('going up: the old focus shrinks into its place in the new view', () => {
		const tr = transition(after, before);
		const start = frameAt(tr, 0);
		const end = frameAt(tr, 1);
		const key = String(usersId);
		expect(start.find((r) => r.key === key)).toMatchObject({ x: 0, y: 0, w: W, h: H });
		expect(end.find((r) => r.key === key)).toMatchObject({
			x: usersBefore.x,
			y: usersBefore.y,
			w: usersBefore.w,
			h: usersBefore.h
		});
		// The blocks of the old view end inside Users' new rectangle.
		for (const r of end.filter((x) => x.alpha === 0)) expect(inside(r, usersBefore)).toBe(true);
	});

	it('cross-fades two views with no block in common', () => {
		const apps = viewOf(root.nodes.find((n) => n.name === 'Applications')!.id!);
		const tr = transition(after, layout(apps));
		const start = frameAt(tr, 0);
		for (const r of start) {
			const old = after.find((a) => a.key === r.key);
			if (old) expect(r).toMatchObject({ x: old.x, y: old.y, alpha: 1 });
			else expect(r.alpha).toBe(0);
		}
	});

	it('after a deletion, the blocks that stay move and the deleted one fades', () => {
		const gone = root.nodes.findIndex((n) => n.name === 'Applications');
		const smaller: View = {
			...root,
			nodes: root.nodes.filter((n, i) => i !== gone && n.parent !== gone).map((n) => ({ ...n }))
		};
		// Re-index parents after removing Applications and its children.
		const kept = root.nodes
			.map((n, i) => (i !== gone && n.parent !== gone ? i : -1))
			.filter((i) => i >= 0);
		smaller.nodes.forEach((n) => {
			if (n.parent !== null && n.parent !== undefined) n.parent = kept.indexOf(n.parent);
		});
		smaller.nodes[0].bytes -= root.nodes[gone].bytes;
		const next = layout(smaller);
		const tr = transition(before, next);
		const end = frameAt(tr, 1);
		const appsKey = String(root.nodes[gone].id);
		expect(end.find((r) => r.key === appsKey)?.alpha).toBe(0);
		const usersEnd = end.find((r) => r.key === String(usersId))!;
		expect(usersEnd.w * usersEnd.h).toBeGreaterThan(usersBefore.w * usersBefore.h);
		const usersStart = frameAt(tr, 0).find((r) => r.key === String(usersId))!;
		expect(usersStart).toMatchObject({ x: usersBefore.x, y: usersBefore.y, w: usersBefore.w });
	});

	it('at the end of the animation (or with no animation) gives the new view directly', () => {
		const tr = transition(before, after);
		expect(strip(frameAt(tr, 1).filter((r) => r.alpha > 0))).toEqual(
			strip(after.filter((r) => r.drawn))
		);
	});
});
