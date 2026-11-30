// Where the icicle tooltip goes (add-icicle-explorer, D3). Pure, so it is tested without a DOM.
//
// The tooltip sits below the block under the pointer (never over it), starting at the pointer and
// growing to the right. When it does not fit, it is mirrored: to the left of the pointer, or above
// the block. When the block leaves no room above or below (a folder as tall as the map), it goes
// next to the pointer instead: below it or, failing that, above it, never over it
// (fix-tooltip-tall-blocks, D1). It always ends inside `bounds`.

export type Rect = { left: number; top: number; right: number; bottom: number };
export type Size = { width: number; height: number };
export type Point = { x: number; y: number };

export type TooltipPlacement = {
	/** Top-left corner, in the same coordinates as `anchor` and `bounds`. */
	x: number;
	y: number;
	/** Which side of the pointer and the block (or of the pointer alone) it ended on. */
	side: { x: 'right' | 'left'; y: 'below' | 'above' };
};

export function placeTooltip(
	anchor: Rect,
	pointer: Point,
	size: Size,
	bounds: Size,
	gap: number
): TooltipPlacement {
	const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), Math.max(max, 0));
	const fits = (y: number) => y >= 0 && y + size.height <= bounds.height;

	let x = pointer.x;
	let sideX: 'right' | 'left' = 'right';
	if (x + size.width > bounds.width) {
		x = pointer.x - size.width;
		sideX = 'left';
	}

	const candidates: [number, 'below' | 'above'][] = [
		[anchor.bottom + gap, 'below'],
		[anchor.top - gap - size.height, 'above'],
		[pointer.y + gap, 'below'],
		[pointer.y - gap - size.height, 'above']
	];
	// Nothing fits only when the box is shorter than the tooltip: keep the old fallback.
	const [y, sideY] = candidates.find(([y]) => fits(y)) ?? candidates[1];

	return {
		x: clamp(x, bounds.width - size.width),
		y: clamp(y, bounds.height - size.height),
		side: { x: sideX, y: sideY }
	};
}
