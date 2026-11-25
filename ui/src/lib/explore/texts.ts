// Texts and paths of the Explorer (add-icicle-explorer, D5). Pure: receives the dictionary and
// the language (add-i18n-foundation, D3), tested in explore.test.ts.

import type { Messages } from '#lib/i18n/messages/es.ts';
import type { Kind, Language, NodeId, View, ViewNode } from '#lib/ipc/types.ts';
import { formatCompactCount } from '#lib/format/number.ts';
import { isWindowsPath } from '#lib/format/path.ts';
import { formatBytes, formatShare } from '#lib/format/size.ts';

export function kindName(t: Messages, kind: Kind): string {
	return t.explore.kinds[kind];
}

/** Legend items: the six kinds, with their token. */
export function legendItems(t: Messages): { color: string; label: string }[] {
	const kinds: Kind[] = ['sys', 'docs', 'cache', 'dev', 'media', 'apps'];
	return kinds.map((k) => ({ color: `kind.${k}`, label: kindName(t, k) }));
}

/** Name of a block as the user reads it: the root is named as the drive. */
export function blockName(t: Messages, node: ViewNode, rootName: string, isRoot: boolean): string {
	if (node.other) return t.explore.otherFiles;
	return node.parent === null && isRoot ? rootName : node.name;
}

/**
 * What the screen reader says for a block (RNF-7); `marked` when it is marked or inside a marked
 * folder (add-deletion-cart).
 */
export function blockLabel(
	t: Messages,
	language: Language,
	node: ViewNode,
	rootName: string,
	isRoot: boolean,
	marked = false
): string {
	const size = formatBytes(node.bytes, language);
	const name = blockName(t, node, rootName, isRoot);
	if (node.other) return t.explore.block.other(size);
	if (node.parent === null && !isRoot) return t.explore.block.up(name, size);
	return itemLabel(t, { ...node, name, marked }, size);
}

/**
 * What the screen reader says for a folder or a large file, in the icicle or in the list: its
 * name and size, whether it is a file or unreadable, whether it is protected and, last, whether
 * it is marked for deletion.
 */
export function itemLabel(
	t: Messages,
	item: {
		name: string;
		isFile: boolean;
		unreadable: boolean;
		protected: boolean;
		marked?: boolean;
	},
	size: string
): string {
	const { block } = t.explore;
	const label = item.isFile
		? block.file(item.name, size)
		: item.unreadable
			? block.unreadable(item.name, size)
			: block.folder(item.name, size);
	const locked = !item.protected
		? label
		: item.isFile
			? block.protectedFile(label)
			: block.protectedFolder(label);
	if (!item.marked) return locked;
	return item.isFile ? block.markedFile(locked) : block.markedFolder(locked);
}

/** Breadcrumbs from the root to the focus; the root named as the drive. */
export function crumbs(view: View, rootName: string): { id: NodeId; label: string }[] {
	return view.ancestors.map((c, i) => ({ id: c.id, label: i === 0 ? rootName : c.name }));
}

function join(base: string, names: string[]): string {
	if (names.length === 0) return base;
	const sep = isWindowsPath(base) ? '\\' : '/';
	const head = base.endsWith(sep) ? base : base + sep;
	return head + names.join(sep);
}

/**
 * Full path of a block, from the scanned root (`rootPath`, `/` or `C:\`), the folders down to the
 * focus and the chain of parents inside the view. Loose files give the path of their folder.
 */
export function nodePath(view: View, index: number, rootPath: string): string {
	const names: string[] = [];
	let i: number | null = index;
	if (view.nodes[index]?.other) i = view.nodes[index].parent;
	while (i !== null && i !== undefined && view.nodes[i].parent !== null) {
		names.unshift(view.nodes[i].name);
		i = view.nodes[i].parent;
	}
	return join(rootPath, [...view.ancestors.slice(1).map((c) => c.name), ...names]);
}

/** «Analizado hace 2 min». */
export function scannedAgo(t: Messages, elapsedMs: number): string {
	const minutes = Math.floor(Math.max(elapsedMs, 0) / 60_000);
	if (minutes < 1) return t.explore.scannedAgo.now;
	if (minutes < 60) return t.explore.scannedAgo.minutes(minutes);
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return t.explore.scannedAgo.hours(hours);
	return t.explore.scannedAgo.days(Math.floor(hours / 24));
}

/** «Analizado hace 2 min · 1,9 M ficheros»; without a scan time, only the files. */
export function headerMeta(
	t: Messages,
	language: Language,
	files: number,
	elapsedMs: number | undefined
): string {
	const count = t.explore.files(files, formatCompactCount(files, language));
	return elapsedMs === undefined ? count : `${scannedAgo(t, elapsedMs)} · ${count}`;
}

export type SelectionCard = {
	name: string;
	path: string;
	size: string;
	/** «78,0 % del disco · Sistema», or just the kind without the drive's total. */
	detail: string;
	color: string;
	isFile: boolean;
	/** Barrendero never deletes it: the card says so (RF-DEL-8). */
	protected: boolean;
};

/** The selection card for a block of the view. */
export function selectionCard(
	t: Messages,
	language: Language,
	view: View,
	index: number,
	root: { name: string; path: string; isRoot: boolean },
	diskBytes: number | undefined
): SelectionCard {
	const node = view.nodes[index];
	const kind = kindName(t, node.kind);
	return {
		name: blockName(t, node, root.name, root.isRoot),
		path: nodePath(view, index, root.path),
		size: formatBytes(node.bytes, language),
		detail: diskBytes ? t.explore.share(formatShare(node.bytes / diskBytes, language), kind) : kind,
		color: `kind.${node.kind}`,
		isFile: node.isFile,
		protected: node.protected
	};
}
