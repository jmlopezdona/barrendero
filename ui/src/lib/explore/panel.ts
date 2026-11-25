// The panel with the children of the focus and the context menu's target (add-folder-panel, D5
// and D7). Pure: receives the dictionary and the language, tested in panel.test.ts.

import type { Messages } from '#lib/i18n/messages/es.ts';
import type { FolderChildren, Kind, Language, NodeId, View } from '#lib/ipc/types.ts';
import { formatCount } from '#lib/format/number.ts';
import { isWindowsPath } from '#lib/format/path.ts';
import { formatBytes, formatShare } from '#lib/format/size.ts';
import {
	EMPTY_CART,
	coveringMark,
	markReason,
	type Cart,
	type MarkReason,
	type MarkTarget
} from './cart.ts';
import type { Selection } from './state.svelte.ts';
import { blockName, itemLabel, kindName, nodePath, type SelectionCard } from './texts.ts';

/** One row of the list: a child of the focus, or its loose files («Otros ficheros»). */
export type PanelRow = {
	/** Stable across renders: the node id, or `other` for the loose files. */
	key: string;
	selection: Selection;
	name: string;
	size: string;
	bytes: number;
	/** Share of the focus, 0–1. */
	fraction: number;
	kind: Kind;
	/** Token of its colour, `kind.*`. */
	color: string;
	file: boolean;
	dim: boolean;
	/** Decorative icon of the row: every folder, empty or not, and every file; none for the loose files. */
	icon?: 'folder' | 'file';
	/** Protected (RF-PRT-1): the row shows the padlock. */
	locked: boolean;
	/** What the screen reader says («Fichero entrevista-completa.mov, 12,1 GB»). */
	label: string;
	/** The folder a click or Intro enters; `undefined` if there is nothing inside. */
	enter?: NodeId;
	/** What its checkbox, the menu and Espacio mark; `undefined` for the loose files (add-deletion-cart). */
	target?: MarkTarget;
	/** Marked, by itself or because it is inside a marked folder: checked and struck through. */
	marked: boolean;
	/** Marked because a folder above is: checked but disabled. */
	inherited: boolean;
	/** Why it cannot be marked or unmarked by itself; `undefined` if it can. */
	reason?: MarkReason;
};

export type Panel = {
	title: string;
	/** «5 elementos»; `undefined` for an empty folder. */
	count?: string;
	rows: PanelRow[];
	/** Footer when the list is cut: «y 1.800 más» and their size. */
	rest?: { label: string; size: string };
	/** Accessible name of the list. */
	listLabel: string;
};

/**
 * The panel of the focus. The loose files go among the children by size, as in the icicle (the
 * view places them before the first child smaller than them).
 */
export function panel(
	t: Messages,
	language: Language,
	children: FolderChildren,
	focus: { name: string; bytes: number; kind: Kind },
	cart: Cart = EMPTY_CART,
	/** Ids from the root to the focus (add-deletion-cart). */
	chain: readonly NodeId[] = []
): Panel {
	const share = (bytes: number) => (focus.bytes > 0 ? bytes / focus.bytes : 0);
	const focusMarked = coveringMark(cart, chain, undefined) !== undefined;
	const rows: PanelRow[] = children.items.map((item) => {
		const size = formatBytes(item.bytes, language);
		const target: MarkTarget = { ...item, chain };
		const covering = coveringMark(cart, chain, item.id);
		const own = covering?.id === item.id;
		const label = itemLabel(t, { ...item, marked: covering !== undefined }, size);
		return {
			key: String(item.id),
			selection: { node: item.id },
			name: item.name,
			size,
			bytes: item.bytes,
			fraction: share(item.bytes),
			kind: item.kind,
			color: `kind.${item.kind}`,
			file: item.isFile,
			dim: false,
			icon: item.isFile ? 'file' : 'folder',
			locked: item.protected,
			label,
			enter: item.hasChildren ? item.id : undefined,
			target,
			marked: covering !== undefined,
			inherited: covering !== undefined && !own,
			reason: own ? undefined : markReason(cart, target)
		};
	});
	if (children.looseBytes > 0) {
		const size = formatBytes(children.looseBytes, language);
		const other: PanelRow = {
			key: 'other',
			selection: { otherOf: children.node },
			name: t.explore.otherFiles,
			size,
			bytes: children.looseBytes,
			fraction: share(children.looseBytes),
			kind: focus.kind,
			color: `kind.${focus.kind}`,
			file: false,
			dim: true,
			icon: undefined,
			locked: false,
			label: t.explore.block.other(size),
			enter: undefined,
			target: undefined,
			marked: focusMarked,
			inherited: focusMarked,
			reason: 'loose'
		};
		const at = rows.findIndex((row) => row.bytes < children.looseBytes);
		rows.splice(at === -1 ? rows.length : at, 0, other);
	}
	const total = children.total + (children.looseBytes > 0 ? 1 : 0);
	return {
		title: t.explore.panel.title(focus.name),
		count: total > 0 ? t.explore.panel.items(total, formatCount(total, language)) : undefined,
		rows,
		rest:
			children.restCount > 0
				? {
						label: t.explore.panel.rest(formatCount(children.restCount, language)),
						size: formatBytes(children.restBytes, language)
					}
				: undefined,
		listLabel: t.explore.panel.list(focus.name)
	};
}

function childPath(focusPath: string, name: string): string {
	const sep = isWindowsPath(focusPath) ? '\\' : '/';
	return focusPath.endsWith(sep) ? focusPath + name : focusPath + sep + name;
}

/**
 * The selection card for a row without a block in the icicle (add-folder-panel, D5). Every row
 * is a child of the focus, so its path is the focus's plus its name; the loose files show the
 * focus's path.
 */
export function rowCard(
	t: Messages,
	language: Language,
	view: View,
	row: PanelRow,
	rootPath: string,
	diskBytes: number | undefined
): SelectionCard {
	const focusPath = nodePath(view, 0, rootPath);
	const kind = kindName(t, row.kind);
	return {
		name: row.name,
		path: row.dim ? focusPath : childPath(focusPath, row.name),
		size: row.size,
		detail: diskBytes ? t.explore.share(formatShare(row.bytes / diskBytes, language), kind) : kind,
		color: row.color,
		isFile: row.file,
		protected: row.locked
	};
}

/** What the context menu shows and acts on. */
export type MenuTarget = {
	header: { name: string; size: string; path: string };
	/** The node whose path the backend reveals or copies: the folder of loose files. */
	node: NodeId;
	/** Name for «Ya no está en el disco». */
	name: string;
};

/** The menu target of block `index` of the view. */
export function blockTarget(
	t: Messages,
	language: Language,
	view: View,
	index: number,
	root: { name: string; path: string; isRoot: boolean }
): MenuTarget {
	const node = view.nodes[index];
	const name = blockName(t, node, root.name, root.isRoot);
	const folder = node.other && node.parent !== null ? view.nodes[node.parent] : node;
	return {
		header: {
			name,
			size: formatBytes(node.bytes, language),
			path: nodePath(view, index, root.path)
		},
		node: folder.id ?? view.focus,
		name: node.other ? blockName(t, folder, root.name, root.isRoot) : name
	};
}

/** The menu target of a row of the list; `focusName` names the folder of the loose files. */
export function rowTarget(
	view: View,
	row: PanelRow,
	rootPath: string,
	focusName: string
): MenuTarget {
	const focusPath = nodePath(view, 0, rootPath);
	const node = 'node' in row.selection ? row.selection.node : row.selection.otherOf;
	return {
		header: {
			name: row.name,
			size: row.size,
			path: row.dim ? focusPath : childPath(focusPath, row.name)
		},
		node,
		name: row.dim ? focusName : row.name
	};
}
