// The Sugerencias screen without the screen (add-suggestions-screen, D2, D3, D6): groups and their
// order, what is selected, the summary and the rows of the confirmation. Pure and tested in
// suggest.test.ts; the texts arrive as the dictionary, so it works in both languages.
// add-suggestion-exclusions (D4): what each rule left out, and suggestions without nodes that can
// never be selected nor counted.

import type { Messages, RuleTexts } from '#lib/i18n/messages/es.ts';
import { formatCount } from '#lib/format/number.ts';
import { truncateMiddle } from '#lib/format/path.ts';
import { formatBytes } from '#lib/format/size.ts';
import type { Group, Language, Safety, Suggestion } from '#lib/ipc/types.ts';
import { displayPath } from '#lib/scan/paths.ts';

type Texts = Messages['suggest'];

/** The groups in the order the screen shows them. */
export const GROUP_ORDER: readonly Group[] = ['dev', 'caches', 'system', 'downloads'];

/** Folders longer than this are cut in the middle on the cards. */
export const PATH_CHARS = 72;

/** What the user decided per rule; a rule without an entry uses `defaultSelected`. */
export type Selection = Readonly<Record<string, boolean>>;

/** «Seguro» comes selected, «Revisar» does not (decision 4 of the proposal). */
export function defaultSelected(safety: Safety): boolean {
	return safety === 'safe';
}

/** Whether it has anything to delete; one without nodes only says what its rule left out. */
export function selectable(suggestion: Suggestion): boolean {
	return suggestion.nodes.length > 0;
}

export function isSelected(selection: Selection, suggestion: Suggestion): boolean {
	if (!selectable(suggestion)) return false;
	return selection[suggestion.rule] ?? defaultSelected(suggestion.safety);
}

export function select(selection: Selection, rule: string, selected: boolean): Selection {
	return { ...selection, [rule]: selected };
}

/** «Solo las seguras»: every safe one selected, no «Revisar». */
export function onlySafe(items: readonly Suggestion[], selection: Selection): Selection {
	const next = { ...selection };
	for (const s of items) if (selectable(s)) next[s.rule] = s.safety === 'safe';
	return next;
}

/** «Ninguna». */
export function selectNone(items: readonly Suggestion[], selection: Selection): Selection {
	const next = { ...selection };
	for (const s of items) if (selectable(s)) next[s.rule] = false;
	return next;
}

export function selectedOf(items: readonly Suggestion[], selection: Selection): Suggestion[] {
	return items.filter((s) => isSelected(selection, s));
}

/**
 * The order of the screen: by group (`GROUP_ORDER`), the largest first in each group and those
 * without nodes last.
 */
export function inScreenOrder(items: readonly Suggestion[]): Suggestion[] {
	const rank = (s: Suggestion) => GROUP_ORDER.indexOf(s.group);
	return [...items].sort(
		(a, b) =>
			rank(a) - rank(b) ||
			Number(!selectable(a)) - Number(!selectable(b)) ||
			b.bytes - a.bytes ||
			(a.rule < b.rule ? -1 : 1)
	);
}

/** The texts of a rule; one the UI does not know shows its id and no explanation. */
export function ruleTexts(texts: Texts, rule: string): RuleTexts | undefined {
	return (texts.rules as Record<string, RuleTexts>)[rule];
}

export function titleOf(texts: Texts, s: Suggestion, language: Language): string {
	const rule = ruleTexts(texts, s.rule);
	return rule ? rule.title(s.folders, formatCount(s.folders, language)) : s.rule;
}

export function explanationOf(texts: Texts, s: Suggestion, language: Language): string | undefined {
	const rule = ruleTexts(texts, s.rule);
	const days = s.olderThanDays == null ? null : formatCount(s.olderThanDays, language);
	return rule?.text(s.folders, days);
}

/** The folder as the screen shows it: `~/…` on macOS, the full path on Windows. */
export function folderOf(s: Suggestion, home: string | null | undefined): string {
	return displayPath(s.commonPath, home);
}

export type CardView = {
	rule: string;
	title: string;
	safety: Safety;
	badge: string;
	path: string;
	/** Cut in the middle when it is longer than `PATH_CHARS`. */
	pathText: string;
	explanation: string | undefined;
	size: string;
	checked: boolean;
	/** Nothing to delete: a card without a checkbox or size. */
	blocked: boolean;
	/** What the rule left out, or why it cannot be suggested; `undefined` if nothing. */
	excludedText: string | undefined;
	/** «Ver los avisos del análisis»: only for unreadable folders. */
	action: 'notices' | undefined;
};

/** `total` is empty for a group with only cards without nodes. */
export type GroupView = { group: Group; name: string; total: string; cards: CardView[] };

/**
 * The line of what a rule left out (D4): «Sin contar 12 carpetas sin permiso» on a card with
 * something to delete; on one without, «No se ha podido leer: …», «Protegida: no se puede
 * borrar · 7,2 GB» or, with both, «No se puede sugerir: …».
 */
export function excludedTextOf(
	texts: Texts,
	s: Suggestion,
	language: Language
): string | undefined {
	const { unreadable, protected: protectedCount, protectedBytes } = s.excluded;
	if (unreadable === 0 && protectedCount === 0) return undefined;
	const t = texts.excluded;
	const size = formatBytes(protectedBytes, language);
	const unreadableText =
		unreadable > 0 ? t.unreadable(unreadable, formatCount(unreadable, language)) : undefined;
	const protectedText =
		protectedCount > 0
			? t.protected(protectedCount, formatCount(protectedCount, language), size)
			: undefined;
	const what =
		unreadableText && protectedText
			? t.both(unreadableText, protectedText)
			: (unreadableText ?? protectedText ?? '');
	if (selectable(s)) return t.notCounted(what);
	if (unreadableText && protectedText) return t.mixed(what);
	if (unreadableText) return t.unreadableOnly(unreadableText);
	return t.protectedOnly(protectedCount, formatCount(protectedCount, language), size);
}

/** The groups with suggestions, in `GROUP_ORDER`, each with its total and its cards by size. */
export function groupsOf(
	items: readonly Suggestion[],
	selection: Selection,
	texts: Texts,
	language: Language,
	home: string | null | undefined
): GroupView[] {
	return GROUP_ORDER.flatMap((group) => {
		const inGroup = items
			.filter((s) => s.group === group)
			.sort(
				(a, b) =>
					Number(!selectable(a)) - Number(!selectable(b)) ||
					b.bytes - a.bytes ||
					(a.rule < b.rule ? -1 : 1)
			);
		if (inGroup.length === 0) return [];
		const bytes = inGroup.reduce((sum, s) => sum + s.bytes, 0);
		return [
			{
				group,
				name: texts.groups[group],
				total: inGroup.some(selectable) ? formatBytes(bytes, language) : '',
				cards: inGroup.map((s) => {
					const path = folderOf(s, home);
					return {
						rule: s.rule,
						title: titleOf(texts, s, language),
						safety: s.safety,
						badge: texts.safety[s.safety],
						path,
						pathText: truncateMiddle(path, PATH_CHARS),
						explanation: explanationOf(texts, s, language),
						size: formatBytes(s.bytes, language),
						checked: isSelected(selection, s),
						blocked: !selectable(s),
						excludedText: excludedTextOf(texts, s, language),
						action: s.excluded.unreadable > 0 ? 'notices' : undefined
					};
				})
			}
		];
	});
}

export type SummaryView = {
	bytes: number;
	total: string;
	detail: string;
	/** Nothing selected: «Revisar y borrar…» is disabled. */
	empty: boolean;
	announce: string;
};

/**
 * The summary of what is selected (D6): the same «hasta N libres» as the drive bar of the
 * Explorer, counting the Trash when there is something in it. Without a drive, only the count.
 */
export function summaryOf(
	items: readonly Suggestion[],
	selection: Selection,
	space: { available: number; trash: number; trashName: string } | undefined,
	texts: Texts,
	language: Language
): SummaryView {
	const selected = selectedOf(items, selection);
	const bytes = selected.reduce((sum, s) => sum + s.bytes, 0);
	const total = formatBytes(bytes, language);
	const count = formatCount(selected.length, language);
	// Those without nodes can never be selected: they do not count in «N de M».
	const all = formatCount(items.filter(selectable).length, language);
	const s = texts.summary;
	let tail: string | undefined;
	if (selected.length === 0) tail = s.nothing;
	else if (space) {
		const free = formatBytes(space.available + bytes + space.trash, language);
		tail = space.trash > 0 ? s.freeAfterTrash(free, space.trashName) : s.freeAfter(free);
	}
	const head = s.count(count, all);
	return {
		bytes,
		total,
		detail: tail ? `${head} · ${tail}` : head,
		empty: selected.length === 0,
		announce: s.announce(total, count, all)
	};
}

/** One row of the confirmation per suggestion (D3). */
export type ConfirmRow = {
	title: string;
	path: string;
	text: string;
	detail?: string;
	bytes: number;
};

/**
 * The rows of the confirmation: the title with one folder («node_modules»), the folder, how many
 * folders («23 carpetas») or, for a rule on the contents of a folder, how many items, and the size.
 */
export function confirmRows(
	selected: readonly Suggestion[],
	texts: Texts,
	language: Language,
	home: string | null | undefined
): ConfirmRow[] {
	return selected.map((s) => {
		const rule = ruleTexts(texts, s.rule);
		const path = folderOf(s, home);
		const detail =
			s.folders > 1
				? texts.folders(s.folders, formatCount(s.folders, language))
				: s.nodes.length > 1
					? texts.items(s.nodes.length, formatCount(s.nodes.length, language))
					: undefined;
		return {
			title: rule ? rule.title(1, formatCount(1, language)) : s.rule,
			path,
			text: truncateMiddle(path, PATH_CHARS),
			detail,
			bytes: s.bytes
		};
	});
}
