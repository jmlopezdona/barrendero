// Block under the pointer (add-icicle-explorer, D4; 02-arquitectura §6.4): the row from `y`,
// then a binary search by `x` inside that row, because the blocks of a view come ordered by
// level and then by position. O(log n).

import { rowRanges, type PxBlock } from './layout.ts';

export type HitIndex = { blocks: readonly PxBlock[]; ranges: { start: number; end: number }[] };

export function hitIndex(blocks: readonly PxBlock[]): HitIndex {
	return { blocks, ranges: rowRanges(blocks) };
}

/**
 * The block whose box (including the gap on its right) contains the point, or `undefined` in a
 * gap left by blocks too small to show, between rows or outside the icicle.
 */
export function blockAt({ blocks, ranges }: HitIndex, x: number, y: number): PxBlock | undefined {
	const row = ranges.findIndex(
		(r) => r && y >= blocks[r.start].py && y < blocks[r.start].py + blocks[r.start].ph
	);
	if (row < 0) return undefined;
	let lo = ranges[row].start;
	let hi = ranges[row].end - 1;
	while (lo <= hi) {
		const mid = (lo + hi) >> 1;
		const b = blocks[mid];
		if (x < b.px) hi = mid - 1;
		else if (x >= b.px + b.fw) lo = mid + 1;
		else return b;
	}
	return undefined;
}
