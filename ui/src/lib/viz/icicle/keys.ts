// Keyboard of the icicle (add-icicle-explorer, D4; RF-EXP-7; Espacio marks since
// add-deletion-cart, D5). Pure: from the current view, the active block and a key, what should
// happen.

import type { NodeId, View } from '#lib/ipc/types.ts';

export type KeyAction =
	| { type: 'select'; index: number }
	| { type: 'enter'; id: NodeId }
	| { type: 'up' }
	| { type: 'mark'; index: number };

/** A block that can become the focus: a folder with something inside. */
export function canEnter(view: View, index: number): boolean {
	const n = view.nodes[index];
	return !!n && n.level > 0 && n.id !== null && !n.isFile && !n.other && n.hasChildren;
}

/**
 * `null`: the key does nothing here (and the caller lets it through). `meta`: ⌘ is held, so ⌘⌫
 * is the shortcut to review and delete (add-deletion-dialog, D7), not «go up».
 */
export function keyAction(view: View, index: number, key: string, meta = false): KeyAction | null {
	const nodes = view.nodes;
	const node = nodes[index];
	if (!node) return null;
	switch (key) {
		case 'ArrowLeft': {
			const prev = nodes[index - 1];
			return prev && prev.level === node.level ? { type: 'select', index: index - 1 } : null;
		}
		case 'ArrowRight': {
			const next = nodes[index + 1];
			return next && next.level === node.level ? { type: 'select', index: index + 1 } : null;
		}
		case 'ArrowDown': {
			const child = nodes.findIndex((n) => n.parent === index);
			return child >= 0 ? { type: 'select', index: child } : null;
		}
		case 'ArrowUp':
			return node.parent === null ? null : { type: 'select', index: node.parent };
		case 'Enter': {
			const id = node.id;
			return canEnter(view, index) && id !== null ? { type: 'enter', id } : null;
		}
		case 'Backspace':
			return !meta && view.ancestors.length > 1 ? { type: 'up' } : null;
		case ' ':
			// Whether it can be marked is the screen's decision: it also says why not.
			return { type: 'mark', index };
		default:
			return null;
	}
}
