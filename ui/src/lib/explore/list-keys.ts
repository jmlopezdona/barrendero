// Keyboard of the panel's list (add-folder-panel, D7; RF-EXP-7). Pure, tested in panel.test.ts.
// The list is one tab stop (roving tabindex); Espacio marks the row (add-deletion-cart, D5).

export type ListAction =
	| { type: 'select'; index: number }
	| { type: 'enter'; index: number }
	| { type: 'up' }
	| { type: 'mark'; index: number }
	| undefined;

/**
 * What `key` does on row `index` of a list of `count` rows; `canEnter` says whether that row is
 * a folder with something inside. With ⌘ held (`meta`), ⌘⌫ is the shortcut to review and
 * delete (add-deletion-dialog, D7), not «go up».
 */
export function listKey(
	key: string,
	index: number,
	count: number,
	canEnter: boolean,
	meta = false
): ListAction {
	if (count === 0) return undefined;
	switch (key) {
		case 'ArrowDown':
			return { type: 'select', index: Math.min(index + 1, count - 1) };
		case 'ArrowUp':
			return { type: 'select', index: Math.max(index - 1, 0) };
		case 'Home':
			return { type: 'select', index: 0 };
		case 'End':
			return { type: 'select', index: count - 1 };
		case 'Enter':
			return canEnter ? { type: 'enter', index } : undefined;
		case 'Backspace':
			return meta ? undefined : { type: 'up' };
		case ' ':
			return { type: 'mark', index };
		default:
			return undefined;
	}
}
