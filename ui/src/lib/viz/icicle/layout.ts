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
	/** Height of each row in px, from the focus down (`icicle.row-*`). */
	heights: readonly number[];
	/** Space between rows and between blocks (`icicle.gap`). */
	gap: number;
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

/** Top of a whole row, in px from the top of the icicle (negative above the focus). */
function topOf(row: number, rows: Rows): number {
	let y = 0;
	if (row >= 0) {
		for (let i = 0; i < row; i++) y += heightOf(i, rows) + rows.gap;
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

/** Total height of an icicle of `depth` rows. */
export function icicleHeight(depth: number, rows: Rows): number {
	return topOf(depth, rows) - rows.gap;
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
