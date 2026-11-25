// Animation between two views (add-icicle-explorer, D4). Pure.
//
// Entering a block zooms the old view so that block fills the top row; going up does the
// opposite. Both views are related by an affine map found through a block they share: the new
// focus inside the old view (entering) or the old focus inside the new one (going up). Blocks in
// both views move from where they were to where they end; blocks only in the old view move with
// the map and fade out; blocks only in the new view start where the map puts them and fade in.
// Without a shared block (e.g. jumping from very deep to the root) the views cross-fade.

import type { View } from '#lib/ipc/types.ts';
import { geosOf, type Geo } from './layout.ts';

export type Transition = { from: Geo[]; to: Geo[] };

/** `x' = shift + x * scale`, `level' = level + drop`. */
type Affine = { scale: number; shift: number; drop: number };

const apply = (m: Affine, g: Geo, alpha: number): Geo => ({
	...g,
	x: m.shift + g.x * m.scale,
	w: g.w * m.scale,
	level: g.level + m.drop,
	alpha
});

const invert = (m: Affine): Affine => ({
	scale: 1 / m.scale,
	shift: -m.shift / m.scale,
	drop: -m.drop
});

/** The map from the old view's units to the new one's, or `null` if they share no block. */
function mapBetween(prev: Geo[], next: Geo[]): Affine | null {
	const nextFocus = next[0];
	const prevFocus = prev[0];
	const inPrev = prev.find((g) => g.key === nextFocus.key);
	if (inPrev && inPrev.w > 0) {
		return { scale: 1 / inPrev.w, shift: -inPrev.x / inPrev.w, drop: -inPrev.level };
	}
	const inNext = next.find((g) => g.key === prevFocus.key);
	if (inNext) return { scale: inNext.w, shift: inNext.x, drop: inNext.level };
	return null;
}

export function transition(prev: View, next: View): Transition {
	const a = geosOf(prev);
	const b = geosOf(next);
	const map = mapBetween(a, b);
	const back = map && invert(map);
	const inNext = new Map(b.map((g) => [g.key, g]));
	const inPrev = new Set(a.map((g) => g.key));
	const from: Geo[] = [];
	const to: Geo[] = [];
	// Leaving blocks first, so the ones that stay are drawn over them.
	for (const g of a) {
		if (inNext.has(g.key)) continue;
		from.push(g);
		to.push(map ? apply(map, g, 0) : { ...g, alpha: 0 });
	}
	for (const g of b) {
		const old = inPrev.has(g.key) ? a.find((x) => x.key === g.key) : undefined;
		from.push(old ?? (back ? apply(back, g, 0) : { ...g, alpha: 0 }));
		to.push(g);
	}
	return { from, to };
}

/** `cubic-bezier(x1, y1, x2, y2)` as a function of time 0–1 (Newton's method on x). */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
	const bez = (a: number, b: number, s: number) =>
		3 * a * s * (1 - s) ** 2 + 3 * b * s ** 2 * (1 - s) + s ** 3;
	const slope = (a: number, b: number, s: number) =>
		3 * a * (1 - s) ** 2 + 6 * (b - a) * s * (1 - s) + 3 * (1 - b) * s ** 2;
	return (t: number) => {
		if (t <= 0) return 0;
		if (t >= 1) return 1;
		let s = t;
		for (let i = 0; i < 8; i++) {
			const d = slope(x1, x2, s);
			if (Math.abs(d) < 1e-6) break;
			s -= (bez(x1, x2, s) - t) / d;
		}
		return bez(y1, y2, Math.min(Math.max(s, 0), 1));
	};
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** The blocks at progress `t` (0–1, already eased). */
export function frameAt({ from, to }: Transition, t: number): Geo[] {
	return to.map((end, i) => {
		const start = from[i];
		return {
			...end,
			x: lerp(start.x, end.x, t),
			w: lerp(start.w, end.w, t),
			level: lerp(start.level, end.level, t),
			alpha: lerp(start.alpha, end.alpha, t)
		};
	});
}
