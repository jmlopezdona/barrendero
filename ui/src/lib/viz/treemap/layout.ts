// Treemap geometry (add-treemap-view, D1 and D2). Pure: no DOM, tested with vitest.
//
// The treemap draws a view like the icicle's, with more levels (`TREEMAP_DEPTH`), as nested
// rectangles. The focus fills the whole area. A folder with visible children gets a header strip
// and, inside a margin, its children squarified (Bruls, Huizing and van Wijk) from biggest to
// smallest, with areas proportional to their size in bytes. What the backend left out for being
// too small keeps its place as an empty gap at the end, so the areas stay honest. A folder whose
// inside is too small to nest, or too narrow for the name in its header, is drawn flat, without
// its children, and a rectangle too small to draw is not drawn, nor anything inside it.

import type { View, ViewNode } from '#lib/ipc/types.ts';
import { tokens } from '#lib/design/tokens.ts';
import { keysOf } from '../icicle/layout.ts';

export type Metrics = {
	/** Height of a folder's header strip (`treemap.header`). */
	header: number;
	/** Margin between a folder's edge and its children, on the sides and below (`treemap.pad`). */
	pad: number;
	/** Space between siblings (`treemap.gap`). */
	gap: number;
	/** Minimum width and height of a folder's inside to draw its children (`treemap.nest-min`). */
	nestMin: number;
	/** Below this width or height a rectangle is not drawn (`treemap.draw-min`). */
	drawMin: number;
	/** Minimum width of a block to draw any text (`treemap.label-min`). */
	labelMin: number;
	/** Minimum height of a block without children for its name (`treemap.label-line`). */
	labelLine: number;
	/** Minimum height for its name and size, in two lines (`treemap.label-lines`). */
	labelLines: number;
};

/** The metrics of the app, from the tokens (`treemap.*`). */
export const METRICS: Metrics = {
	header: tokens.treemap.header,
	pad: tokens.treemap.pad,
	gap: tokens.treemap.gap,
	nestMin: tokens.treemap['nest-min'],
	drawMin: tokens.treemap['draw-min'],
	labelMin: tokens.treemap['label-min'],
	labelLine: tokens.treemap['label-line'],
	labelLines: tokens.treemap['label-lines']
};

/** The text a rectangle gets: a header line, name and size, only the name, or nothing. */
export type Label = 'header' | 'two' | 'one' | 'none';

/** What text fits in `r` (at its current size: it is asked again on every frame). */
export function labelOf(r: Box & { nested: boolean }, m: Metrics): Label {
	if (r.w < m.labelMin) return 'none';
	if (r.nested) return 'header';
	if (r.h >= m.labelLines) return 'two';
	if (r.h >= m.labelLine) return 'one';
	return 'none';
}

/** A rectangle in px, relative to the top-left corner of the treemap. */
export type Box = { x: number; y: number; w: number; h: number };

export type Rect = Box & {
	/** Index of the block in its view (`view.nodes`). */
	index: number;
	/** Stable across views: the node id, or `other:<parent key>` for loose files. */
	key: string;
	node: ViewNode;
	/** Has a header and its children inside (the focus always has both). */
	nested: boolean;
	/** False when it has no room to be drawn, or is inside a folder drawn flat. */
	drawn: boolean;
	/** 0–1: during an animation, blocks that only exist in one of two views fade. */
	alpha: number;
};

/**
 * The areas of `values` (already in px², in order) laid out in `box` as squarified rows: each
 * row along the shorter side, adding items while the worst aspect ratio of the row improves.
 */
export function squarify(values: readonly number[], box: Box): Box[] {
	const out: Box[] = [];
	let { x, y, w, h } = box;
	let i = 0;
	while (i < values.length) {
		const short = Math.min(w, h);
		if (short <= 0) break;
		const worst = (sum: number, max: number, min: number) =>
			Math.max((short * short * max) / (sum * sum), (sum * sum) / (short * short * min));
		let sum = values[i];
		let max = values[i];
		let min = values[i];
		let j = i + 1;
		while (j < values.length) {
			const v = values[j];
			const next = worst(sum + v, Math.max(max, v), Math.min(min, v));
			if (next > worst(sum, max, min)) break;
			sum += v;
			max = Math.max(max, v);
			min = Math.min(min, v);
			j++;
		}
		if (w >= h) {
			// A column on the left, as tall as the box.
			const cw = sum / h;
			let yy = y;
			for (let k = i; k < j; k++) {
				const rh = values[k] / cw;
				out.push({ x, y: yy, w: cw, h: rh });
				yy += rh;
			}
			x += cw;
			w -= cw;
		} else {
			// A row on top, as wide as the box.
			const rh = sum / w;
			let xx = x;
			for (let k = i; k < j; k++) {
				const cw = values[k] / rh;
				out.push({ x: xx, y, w: cw, h: rh });
				xx += cw;
			}
			y += rh;
			h -= rh;
		}
		i = j;
	}
	return out;
}

/** Children of each block of a view, in the order they come (biggest first). */
export function childrenOf(view: View): number[][] {
	const kids: number[][] = view.nodes.map(() => []);
	view.nodes.forEach((n, i) => {
		if (n.parent !== null && n.parent !== undefined) kids[n.parent].push(i);
	});
	return kids;
}

/** Where the inside of a nested folder starts: under the header, within the margin. */
export function insideOf(r: Box, m: Metrics): Box {
	return {
		x: r.x + m.pad,
		y: r.y + m.header,
		w: Math.max(r.w - 2 * m.pad, 0),
		h: Math.max(r.h - m.header - m.pad, 0)
	};
}

/** The rectangles of a view in a `width` × `height` treemap, in the order of `view.nodes`. */
export function layoutTreemap(view: View, width: number, height: number, m: Metrics): Rect[] {
	const keys = keysOf(view);
	const kids = childrenOf(view);
	const rects: Rect[] = view.nodes.map((node, index) => ({
		index,
		key: keys[index],
		node,
		x: 0,
		y: 0,
		w: 0,
		h: 0,
		nested: false,
		drawn: false,
		alpha: 1
	}));
	if (rects.length === 0) return rects;

	const place = (index: number, box: Box) => {
		const r = rects[index];
		Object.assign(r, box, { drawn: true });
		const children = kids[index];
		if (index === 0) r.nested = true;
		if (children.length === 0 || r.node.bytes <= 0) return;
		const inside = insideOf(r, m);
		// A folder nests only with room for its children and for the name in its header: a header
		// strip without a name says nothing (the tooltip names a flat folder).
		if (index !== 0 && (inside.w < m.nestMin || inside.h < m.nestMin || r.w < m.labelMin)) return;
		r.nested = true;
		if (inside.w <= 0 || inside.h <= 0) return;
		// A dark `gap` around the children on the four sides, as between siblings: each box gives
		// up `gap` on its right and bottom, so they are laid out from one `gap` in, and the last
		// one ends one `gap` before the edge of the inside. Every edge is then a block's colour
		// against the dark inside, with no band of the folder's colour touching its children
		// (fix-crisp-map-edges, D5).
		const room = {
			x: inside.x + m.gap,
			y: inside.y + m.gap,
			w: inside.w - m.gap,
			h: inside.h - m.gap
		};
		if (room.w <= 0 || room.h <= 0) return;
		const area = room.w * room.h;
		const values = children.map((c) => (Math.max(rects[c].node.bytes, 0) / r.node.bytes) * area);
		// What the view left out of this folder: an empty gap in the last place.
		const rest = area - values.reduce((a, v) => a + v, 0);
		if (rest > area * 1e-3) values.push(rest);
		const boxes = squarify(
			values.map((v) => Math.max(v, 0)),
			room
		);
		children.forEach((c, i) => {
			const b = boxes[i];
			if (!b) return;
			const w = b.w - m.gap;
			const h = b.h - m.gap;
			if (w >= m.drawMin && h >= m.drawMin && values[i] > 0) place(c, { x: b.x, y: b.y, w, h });
		});
	};
	place(0, { x: 0, y: 0, w: width, h: height });
	return rects;
}
