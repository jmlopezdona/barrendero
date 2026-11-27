// Keyboard of the treemap (add-treemap-view, D3). Pure.
//
// The same keys as the icicle (`icicle/keys.ts`, RF-EXP-7), over the same view, but never onto a
// block that is not drawn: ←/→ skip them looking further in the same direction, along the same
// level; ↓ goes to the first drawn child. A block that is not drawn cannot be seen, so the
// keyboard never lands on it.

import type { View } from '#lib/ipc/types.ts';
import { keyAction, type KeyAction } from '../icicle/keys.ts';

export function treemapKeyAction(
	view: View,
	drawn: readonly boolean[],
	index: number,
	key: string,
	meta = false
): KeyAction | null {
	const nodes = view.nodes;
	const node = nodes[index];
	if (!node) return null;
	if (key === 'ArrowLeft' || key === 'ArrowRight') {
		const step = key === 'ArrowLeft' ? -1 : 1;
		for (let i = index + step; i >= 0 && i < nodes.length; i += step) {
			if (nodes[i].level !== node.level) return null;
			if (drawn[i]) return { type: 'select', index: i };
		}
		return null;
	}
	if (key === 'ArrowDown') {
		const child = nodes.findIndex((n, i) => n.parent === index && drawn[i]);
		return child >= 0 ? { type: 'select', index: child } : null;
	}
	return keyAction(view, index, key, meta);
}
