import { describe, expect, it } from 'vitest';
import { MIN_FRACTION, MockTree, TREE_FIXTURES } from '#lib/ipc/mock-tree.ts';
import type { View } from '#lib/ipc/types.ts';
import { hitAt } from './hit.ts';
import { treemapKeyAction } from './keys.ts';
import { childrenOf, insideOf, layoutTreemap, METRICS } from './layout.ts';

const mac = new MockTree(TREE_FIXTURES.macos);
const view: View = mac.view(mac.root, 4, MIN_FRACTION);
const rects = layoutTreemap(view, 990, 580, METRICS);
const find = (name: string) => view.nodes.findIndex((n) => n.name === name);
const centre = (i: number) => ({ x: rects[i].x + rects[i].w / 2, y: rects[i].y + rects[i].h / 2 });

describe('hitAt', () => {
	it('gives the deepest drawn block under the point', () => {
		const kids = childrenOf(view);
		for (const r of rects) {
			if (!r.drawn || r.index === 0 || r.nested) continue;
			const { x, y } = centre(r.index);
			expect(hitAt(rects, METRICS, x, y)).toEqual({ type: 'block', index: r.index });
			expect(kids[r.index].some((c) => rects[c].drawn)).toBe(false);
		}
	});

	it('gives a nested folder on its header', () => {
		const users = rects[find('Users')];
		expect(users.nested).toBe(true);
		expect(hitAt(rects, METRICS, users.x + 5, users.y + 5)).toEqual({
			type: 'block',
			index: users.index
		});
	});

	it('goes up on the focus header and only selects on its gap', () => {
		expect(hitAt(rects, METRICS, 400, 5)).toEqual({ type: 'header' });
		// The right margin of the focus, under its header, is not inside any child.
		expect(hitAt(rects, METRICS, 989, 300)).toEqual({ type: 'gap' });
	});

	it('gives the folder on the gap the view left inside it', () => {
		const deep = view;
		const r = rects;
		const kids = childrenOf(deep);
		const folder = r.find((x) => x.index > 0 && x.nested && x.drawn)!;
		const inside = insideOf(folder, METRICS);
		// A point in the folder's bottom margin is not inside any of its children.
		const y = inside.y + inside.h + 1;
		const x = folder.x + folder.w / 2;
		expect(kids[folder.index].every((c) => !r[c].drawn || y >= r[c].y + r[c].h)).toBe(true);
		expect(hitAt(r, METRICS, x, y)).toEqual({ type: 'block', index: folder.index });
	});

	it('gives nothing outside the treemap', () => {
		expect(hitAt(rects, METRICS, -1, 10)).toBeUndefined();
		expect(hitAt(rects, METRICS, 10, 600)).toBeUndefined();
	});
});

describe('treemapKeyAction', () => {
	const all = rects.map((r) => r.drawn);

	it('moves along a level skipping blocks that are not drawn', () => {
		const level = view.nodes.map((n, i) => ({ n, i })).filter(({ n }) => n.level === 2);
		expect(level.length).toBeGreaterThan(2);
		const [a, b, c] = level.map(({ i }) => i);
		const drawn = all.map((d, i) => d && i !== b);
		expect(treemapKeyAction(view, drawn, a, 'ArrowRight')).toEqual({ type: 'select', index: c });
		expect(treemapKeyAction(view, drawn, c, 'ArrowLeft')).toEqual({ type: 'select', index: a });
	});

	it('stops at the edges of a level', () => {
		const firstOfLevel1 = view.nodes.findIndex((n) => n.level === 1);
		expect(treemapKeyAction(view, all, firstOfLevel1, 'ArrowLeft')).toBeNull();
		const lastOfLevel1 = view.nodes.map((n) => n.level).lastIndexOf(1);
		const nextLevel = view.nodes[lastOfLevel1 + 1];
		expect(nextLevel?.level).not.toBe(1);
		const onlyLevel1 = all.map((d, i) => d && view.nodes[i].level !== 2);
		expect(treemapKeyAction(view, onlyLevel1, lastOfLevel1, 'ArrowRight')).toBeNull();
	});

	it('goes down to the first drawn child', () => {
		const kids = childrenOf(view)[0];
		const drawn = all.map((d, i) => d && i !== kids[0]);
		const firstDrawn = kids.find((k) => drawn[k]);
		expect(firstDrawn).toBe(kids[1]);
		expect(treemapKeyAction(view, drawn, 0, 'ArrowDown')).toEqual({
			type: 'select',
			index: firstDrawn
		});
		const none = all.map((d, i) => d && !kids.includes(i));
		expect(treemapKeyAction(view, none, 0, 'ArrowDown')).toBeNull();
	});

	it('keeps ↑, Intro, Retroceso and Espacio of the icicle', () => {
		const users = find('Users');
		expect(treemapKeyAction(view, all, users, 'ArrowUp')).toEqual({ type: 'select', index: 0 });
		expect(treemapKeyAction(view, all, users, 'Enter')).toEqual({
			type: 'enter',
			id: view.nodes[users].id
		});
		expect(treemapKeyAction(view, all, users, ' ')).toEqual({ type: 'mark', index: users });
		expect(treemapKeyAction(view, all, users, 'Backspace')).toBeNull();
	});

	it('never lands on a block that is not drawn', () => {
		const drawn = all.map((d, i) => d && i % 3 !== 1);
		for (let i = 0; i < view.nodes.length; i++) {
			if (!drawn[i]) continue;
			for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp']) {
				const a = treemapKeyAction(view, drawn, i, key);
				if (a?.type === 'select' && key !== 'ArrowUp') expect(drawn[a.index]).toBe(true);
			}
		}
	});
});
