// Block under the pointer in the treemap (add-treemap-view, D4 and D5). Pure.
//
// The rectangles of a view come level by level, so a child always comes after its folder: the
// last drawn rectangle containing the point is the deepest one. A view has at most 1,400 blocks,
// so a linear search is enough (well under a millisecond).

import type { Box, Metrics, Rect } from './layout.ts';

export type Hit =
	/** On a block: a child, a leaf, or the header or the gap of a nested folder. */
	| { type: 'block'; index: number }
	/** On the focus's header: goes up (or, at the root, selects it). */
	| { type: 'header' }
	/** On the focus's gap (what the view left out): selects the focus without going up. */
	| { type: 'gap' };

const inside = (r: Box, x: number, y: number) =>
	x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** What is under the point, or `undefined` outside the treemap. */
export function hitAt(
	rects: readonly Rect[],
	m: Pick<Metrics, 'header'>,
	x: number,
	y: number
): Hit | undefined {
	for (let i = rects.length - 1; i > 0; i--) {
		const r = rects[i];
		if (r.drawn && inside(r, x, y)) return { type: 'block', index: i };
	}
	const focus = rects[0];
	if (!focus || !inside(focus, x, y)) return undefined;
	return y < focus.y + m.header ? { type: 'header' } : { type: 'gap' };
}
