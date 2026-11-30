// Icicle geometry (add-icicle-explorer, D4). Pure: no DOM, tested with vitest.
//
// A view from the backend gives each block its position and width relative to the focus, in
// [0, 1], and its level (0 = focus). The icicle works with `Geo` (that, plus an opacity, in units
// that can be interpolated between two views) and turns it into pixels (`PxBlock`) to draw it
// and to find the block under the pointer.

import type { View, ViewNode } from '#lib/ipc/types.ts';

/** A block in relative units: `x` and `w` in focus widths, `level` in rows (may be fractional). */
export type Geo = {
	/** Stable across views: the node id, or `other:<parent key>` for loose files. */
	key: string;
	node: ViewNode;
	x: number;
	w: number;
	level: number;
	/** 0–1: blocks that only exist in one of two views fade in or out. */
	alpha: number;
};

export type Rows = {
	/** Height of each row shown in px, from the focus down (`icicleRows`). */
	heights: readonly number[];
	/** Space between rows and between blocks (`icicle.gap`). */
	gap: number;
	/**
	 * Space above each row (index 0 unused), when it is not `gap`: between two tables of rows, a
	 * row that only one of them has grows from nothing (`lerpRows`).
	 */
	gaps?: readonly number[];
};

/** What decides the rows of the icicle (adapt-icicle-depth, D2), from the `icicle.*` tokens. */
export type RowMetrics = {
	/** Fixed height of the focus row (`icicle.row-0`). */
	top: number;
	/** Weights of the rows below the focus when sharing the height (`icicle.row-1…4`); the last one repeats. */
	weights: readonly number[];
	/** No row below the focus gets less (`icicle.row-min`). */
	min: number;
	gap: number;
	/** A row is worth showing if one of its blocks is this wide: its name fits (`icicle.label-min`). */
	labelMin: number;
};

export type PxBlock = Geo & {
	/** Index of the block in its view (`view.nodes`). */
	index: number;
	px: number;
	py: number;
	/** Width including the gap on its right: what the pointer hits. */
	fw: number;
	/** Width and height drawn, without the gap that separates it from its right neighbour. */
	pw: number;
	ph: number;
	showLabel: boolean;
	padded: boolean;
};

/** Key of each block of a view, in the same order as `view.nodes`. */
export function keysOf(view: View): string[] {
	const keys: string[] = [];
	view.nodes.forEach((node, i) => {
		const parentKey = node.parent === null ? '' : keys[node.parent];
		keys[i] = node.id === null ? `other:${parentKey}` : String(node.id);
	});
	return keys;
}

/** The blocks of a view as they are when nothing moves. */
export function geosOf(view: View): Geo[] {
	const keys = keysOf(view);
	return view.nodes.map((node, i) => ({
		key: keys[i],
		node,
		x: node.offset,
		w: node.width,
		level: node.level,
		alpha: 1
	}));
}

/** Height of a row; above the focus and below the last row, the nearest one. */
function heightOf(row: number, rows: Rows): number {
	const last = rows.heights.length - 1;
	return rows.heights[Math.min(Math.max(row, 0), last)];
}

/** Space above a row (between it and the one before). */
function gapAbove(row: number, rows: Rows): number {
	return rows.gaps?.[row] ?? rows.gap;
}

/** Top of a whole row, in px from the top of the icicle (negative above the focus). */
function topOf(row: number, rows: Rows): number {
	let y = 0;
	if (row >= 0) {
		for (let i = 0; i < row; i++) y += heightOf(i, rows) + gapAbove(i + 1, rows);
	} else {
		for (let i = -1; i >= row; i--) y -= heightOf(i, rows) + rows.gap;
	}
	return y;
}

/** Top of a row, interpolated for fractional levels (a block moving between rows). */
export function rowTop(level: number, rows: Rows): number {
	const lo = Math.floor(level);
	const t = level - lo;
	return t === 0 ? topOf(lo, rows) : topOf(lo, rows) * (1 - t) + topOf(lo + 1, rows) * t;
}

/** Height of a row, interpolated for fractional levels. */
export function rowHeight(level: number, rows: Rows): number {
	const lo = Math.floor(level);
	const t = level - lo;
	return t === 0 ? heightOf(lo, rows) : heightOf(lo, rows) * (1 - t) + heightOf(lo + 1, rows) * t;
}

/**
 * How many rows the icicle shows and how tall each one is (adapt-icicle-depth, D2). Rows go down
 * to the deepest one with a block wide enough for its name, or to the selected block's if it is
 * deeper, as long as no row below the focus gets less than `min`. The focus row keeps its height
 * and the others share the rest by their weights, so the icicle fills `height`.
 */
export function icicleRows(
	view: View,
	width: number,
	height: number,
	selected: number | undefined,
	m: RowMetrics
): Rows {
	let useful = 1;
	let levels = 1;
	for (const node of view.nodes) {
		levels = Math.max(levels, node.level + 1);
		if (node.level > 0 && node.width * width - m.gap >= m.labelMin) {
			useful = Math.max(useful, node.level + 1);
		}
	}
	const selectedRow = selected === undefined ? 0 : (view.nodes[selected]?.level ?? 0);
	const fit = 1 + Math.max(0, Math.floor((height - m.top) / (m.min + m.gap)));
	const count = Math.max(1, Math.min(Math.max(useful, selectedRow + 1), fit, levels));
	const room = Math.max(height - m.top - (count - 1) * m.gap, 0);
	const weights = Array.from(
		{ length: count - 1 },
		(_, i) => m.weights[Math.min(i, m.weights.length - 1)]
	);
	return { heights: [m.top, ...share(room, weights, m.min)], gap: m.gap };
}

/**
 * `room` shared by `weights`, but none under `min`: those get `min` and the others share what is
 * left by their weights, until no share is under it (`room` always holds them all at `min`).
 */
function share(room: number, weights: readonly number[], min: number): number[] {
	const fixed = weights.map(() => false);
	for (;;) {
		let left = room;
		let total = 0;
		weights.forEach((w, i) => (fixed[i] ? (left -= min) : (total += w)));
		const out = weights.map((w, i) => (fixed[i] ? min : (left * w) / total));
		const under = out.findIndex((h, i) => !fixed[i] && h < min);
		if (under < 0 || total === 0) return out;
		fixed[under] = true;
	}
}

/** The view with only the blocks of its first `count` rows (they come first: ordered by level). */
export function trimView(view: View, count: number): View {
	const end = view.nodes.findIndex((node) => node.level >= count);
	return end < 0 ? view : { ...view, nodes: view.nodes.slice(0, end) };
}

/** The block itself if it is in the first `count` rows, or its ancestor in the last of them. */
export function shownAncestor(view: View, index: number, count: number): number {
	let i = index;
	while (view.nodes[i] && view.nodes[i].level >= count && view.nodes[i].parent !== null) {
		i = view.nodes[i].parent as number;
	}
	return i;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Two tables of rows at progress `t` (0–1): rows that only one of them has grow from, or shrink
 * to, nothing, together with the gap above them, so the icicle keeps its height all along.
 */
export function lerpRows(from: Rows, to: Rows, t: number): Rows {
	const n = Math.max(from.heights.length, to.heights.length);
	const heights: number[] = [];
	const gaps: number[] = [0];
	for (let row = 0; row < n; row++) {
		heights.push(lerp(from.heights[row] ?? 0, to.heights[row] ?? 0, t));
		if (row > 0) {
			const a = row < from.heights.length ? gapAbove(row, from) : 0;
			const b = row < to.heights.length ? gapAbove(row, to) : 0;
			gaps.push(lerp(a, b, t));
		}
	}
	return { heights, gap: to.gap, gaps };
}

/**
 * Blocks in px for a width. `labelMin`: narrower blocks get no label; `padMin`: narrower blocks
 * get no inner padding.
 */
export function toPx(
	geos: readonly Geo[],
	width: number,
	rows: Rows,
	labelMin: number,
	padMin: number
): PxBlock[] {
	return geos.map((g, index) => {
		const px = g.x * width;
		const full = g.w * width;
		const pw = Math.max(full - rows.gap, 0);
		return {
			...g,
			index,
			px,
			py: rowTop(g.level, rows),
			fw: full,
			pw,
			ph: rowHeight(g.level, rows),
			showLabel: pw >= labelMin,
			padded: pw >= padMin
		};
	});
}

/** Where each row starts and ends in a list of blocks ordered by level and then by position. */
export function rowRanges(blocks: readonly { level: number }[]): { start: number; end: number }[] {
	const ranges: { start: number; end: number }[] = [];
	blocks.forEach((b, i) => {
		const row = Math.round(b.level);
		if (!ranges[row]) ranges[row] = { start: i, end: i + 1 };
		else ranges[row].end = i + 1;
	});
	return ranges;
}
