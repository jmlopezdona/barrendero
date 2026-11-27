// Animation of the treemap between two views (add-treemap-view, D6). Pure.
//
// The same idea as the icicle's (`icicle/tween.ts`), in two dimensions. Both views are related
// by a block they share: the new focus inside the old view (entering, or the same focus after a
// deletion) or the old focus inside the new one (going up). That block's rectangle in one view
// and in the other give an affine map per axis. Blocks in both views move from where they were
// to where they end; blocks only in the old view move with the map and fade out; blocks only in
// the new view start where the inverse map puts them and fade in. Without a shared block, the
// views cross-fade. Only drawn rectangles take part.

import type { Box, Rect } from './layout.ts';

export type Transition = { from: Rect[]; to: Rect[] };

/** `x' = x * sx + tx`, `y' = y * sy + ty`. */
type Affine = { sx: number; tx: number; sy: number; ty: number };

/** The map that takes box `a` onto box `b`. */
function between(a: Box, b: Box): Affine | null {
	if (a.w <= 0 || a.h <= 0) return null;
	const sx = b.w / a.w;
	const sy = b.h / a.h;
	return { sx, tx: b.x - a.x * sx, sy, ty: b.y - a.y * sy };
}

const invert = (m: Affine): Affine => ({
	sx: 1 / m.sx,
	tx: -m.tx / m.sx,
	sy: 1 / m.sy,
	ty: -m.ty / m.sy
});

const apply = (m: Affine, r: Rect, alpha: number): Rect => ({
	...r,
	x: r.x * m.sx + m.tx,
	y: r.y * m.sy + m.ty,
	w: r.w * m.sx,
	h: r.h * m.sy,
	alpha
});

/** The map from the old view's px to the new one's, or `null` if they share no block. */
function mapBetween(prev: readonly Rect[], next: readonly Rect[]): Affine | null {
	const nextFocus = next[0];
	const prevFocus = prev[0];
	if (!nextFocus || !prevFocus) return null;
	const inPrev = prev.find((r) => r.key === nextFocus.key);
	if (inPrev) return between(inPrev, nextFocus);
	const inNext = next.find((r) => r.key === prevFocus.key);
	if (inNext) return between(prevFocus, inNext);
	return null;
}

export function transition(prevAll: readonly Rect[], nextAll: readonly Rect[]): Transition {
	const prev = prevAll.filter((r) => r.drawn);
	const next = nextAll.filter((r) => r.drawn);
	const map = mapBetween(prev, next);
	const back = map && invert(map);
	const inNext = new Set(next.map((r) => r.key));
	const inPrev = new Map(prev.map((r) => [r.key, r]));
	const from: Rect[] = [];
	const to: Rect[] = [];
	// Leaving blocks first, so the ones that stay are drawn over them. They are no longer in the
	// view: index -1, so nothing can be selected through them.
	for (const r of prev) {
		if (inNext.has(r.key)) continue;
		const gone = { ...r, index: -1 };
		from.push(gone);
		to.push(map ? apply(map, gone, 0) : { ...gone, alpha: 0 });
	}
	for (const r of next) {
		const old = inPrev.get(r.key);
		from.push(
			old
				? { ...r, x: old.x, y: old.y, w: old.w, h: old.h, alpha: old.alpha }
				: back
					? apply(back, r, 0)
					: { ...r, alpha: 0 }
		);
		to.push(r);
	}
	return { from, to };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** The rectangles at progress `t` (0–1, already eased). */
export function frameAt({ from, to }: Transition, t: number): Rect[] {
	return to.map((end, i) => {
		const start = from[i];
		return {
			...end,
			x: lerp(start.x, end.x, t),
			y: lerp(start.y, end.y, t),
			w: lerp(start.w, end.w, t),
			h: lerp(start.h, end.h, t),
			alpha: lerp(start.alpha, end.alpha, t)
		};
	});
}
