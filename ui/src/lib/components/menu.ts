// Where the context menu goes (add-folder-panel, D6). Pure, so it is tested without a DOM.
//
// The menu opens at a point (the pointer, or the bottom-left corner of the block or row for the
// keyboard), growing right and down, and is mirrored on each axis when it does not fit, like the
// tooltip: it is `placeTooltip` with the point as its anchor and no gap.

import { placeTooltip, type Size, type TooltipPlacement } from './tooltip.ts';

export type Point = { x: number; y: number };

/** A menu entry or a separator line. */
export type MenuItem =
	| {
			id: string;
			label: string;
			icon: import('svelte').Component<{ size?: number; strokeWidth?: number; class?: string }>;
			/** Already formatted («⌥⌘C»). */
			shortcut?: string;
			disabled?: boolean;
			/** Why it is disabled, in a line under its label and in its accessible name. */
			detail?: string;
			/** Small badge after the label («IA»). */
			badge?: string;
	  }
	| 'separator';

export function placeMenu(point: Point, size: Size, bounds: Size): TooltipPlacement {
	const anchor = { left: point.x, right: point.x, top: point.y, bottom: point.y };
	return placeTooltip(anchor, point.x, size, bounds, 0);
}

/**
 * The next enabled entry from `from` in direction `step` (1 or -1), wrapping around; `from` -1
 * with step 1 gives the first one. `undefined` if none is enabled.
 */
export function nextEnabled(items: MenuItem[], from: number, step: 1 | -1): number | undefined {
	const n = items.length;
	for (let i = 1; i <= n; i++) {
		const index = (((from + step * i) % n) + n) % n;
		const item = items[index];
		if (item !== 'separator' && !item.disabled) return index;
	}
	return undefined;
}
