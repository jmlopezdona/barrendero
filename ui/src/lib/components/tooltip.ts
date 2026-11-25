// Where the icicle tooltip goes (add-icicle-explorer, D3). Pure, so it is tested without a DOM.
//
// The tooltip sits below the block under the pointer (never over it), starting at the pointer and
// growing to the right. When it does not fit, it is mirrored: to the left of the pointer, or above
// the block. It always ends inside `bounds`.

export type Rect = { left: number; top: number; right: number; bottom: number };
export type Size = { width: number; height: number };

export type TooltipPlacement = {
	/** Top-left corner, in the same coordinates as `anchor` and `bounds`. */
	x: number;
	y: number;
	/** Which side of the pointer and the block it ended on. */
	side: { x: 'right' | 'left'; y: 'below' | 'above' };
};

export function placeTooltip(
	anchor: Rect,
	pointerX: number,
	size: Size,
	bounds: Size,
	gap: number
): TooltipPlacement {
	const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), Math.max(max, 0));

	let x = pointerX;
	let sideX: 'right' | 'left' = 'right';
	if (x + size.width > bounds.width) {
		x = pointerX - size.width;
		sideX = 'left';
	}

	let y = anchor.bottom + gap;
	let sideY: 'below' | 'above' = 'below';
	if (y + size.height > bounds.height) {
		y = anchor.top - gap - size.height;
		sideY = 'above';
	}

	return {
		x: clamp(x, bounds.width - size.width),
		y: clamp(y, bounds.height - size.height),
		side: { x: sideX, y: sideY }
	};
}
