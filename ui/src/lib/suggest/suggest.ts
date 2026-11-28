// The Sugerencias screen without the screen (add-suggestions-screen, D2, D3, D6): groups and their
// order, what is selected, the summary and the rows of the confirmation. Pure and tested in
// suggest.test.ts; the texts arrive as the dictionary, so it works in both languages.
// add-suggestion-exclusions (D4): what each rule left out, and suggestions without nodes that can
// never be selected nor counted.
// add-ai-drive-analysis (D7): Claude's recommendations for the drive share the selection, the
// summary and the confirmation, under the keys `claude:<node>`. They are never selected on
// opening nor by «Solo las seguras»: only the user selects them.

import type { Messages, RuleTexts } from '#lib/i18n/messages/es.ts';
import type { NodeId, Recommendation } from '#lib/ipc/types.ts';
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

/** The key of a Claude recommendation in the selection (D7). */
export function claudeKey(node: NodeId): string {
	return `claude:${node}`;
}

/** The selection without any Claude recommendation. */
export function withoutClaude(selection: Selection): Record<string, boolean> {
	return Object.fromEntries(
		Object.entries(selection).filter(([key]) => !key.startsWith('claude:'))
	);
}

/**
 * Whether a Claude recommendation has a checkbox: not protected, and an action that deletes or
 * asks to look first. «Conservar» and «Mover a otro disco» are advice (RF-AI-3).
 */
export function claudeSelectable(rec: Recommendation): boolean {
	return !rec.protected && rec.action !== 'keep' && rec.action !== 'move';
}

/** Only what the user selected: never by default. */
export function isClaudeSelected(selection: Selection, rec: Recommendation): boolean {
	return claudeSelectable(rec) && selection[claudeKey(rec.node)] === true;
}

export function selectedClaudeOf(
	recs: readonly Recommendation[],
	selection: Selection
): Recommendation[] {
	return recs.filter((rec) => isClaudeSelected(selection, rec));
}

/**
 * The selection without the Claude recommendations that are no longer in the report (deleted,
 * or now covered by a rule) or no longer selectable.
 */
export function pruneClaude(selection: Selection, recs: readonly Recommendation[]): Selection {
	const keep = new Set(recs.filter(claudeSelectable).map((rec) => claudeKey(rec.node)));
	return Object.fromEntries(
		Object.entries(selection).filter(([key]) => !key.startsWith('claude:') || keep.has(key))
	);
}

/** «Solo las seguras»: every safe one of the rules selected, no «Revisar» and nothing of Claude. */
export function onlySafe(items: readonly Suggestion[], selection: Selection): Selection {
	const next = withoutClaude(selection);
	for (const s of items) if (selectable(s)) next[s.rule] = s.safety === 'safe';
	return next;
}

/** «Ninguna»: also Claude's. */
export function selectNone(items: readonly Suggestion[], selection: Selection): Selection {
	const next = withoutClaude(selection);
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
	/** Selected recommendations of Claude, for «Incluye 1 sugerencia de Claude». */
	claude: number;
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
	language: Language,
	recs: readonly Recommendation[] = []
): SummaryView {
	const selected = selectedOf(items, selection);
	const claude = selectedClaudeOf(recs, selection);
	const n = selected.length + claude.length;
	const bytes =
		selected.reduce((sum, s) => sum + s.bytes, 0) + claude.reduce((sum, r) => sum + r.bytes, 0);
	const total = formatBytes(bytes, language);
	const count = formatCount(n, language);
	// Those without nodes, and Claude's without a checkbox, can never be selected: they do not
	// count in «N de M».
	const all = formatCount(
		items.filter(selectable).length + recs.filter(claudeSelectable).length,
		language
	);
	const s = texts.summary;
	let tail: string | undefined;
	if (n === 0) tail = s.nothing;
	else if (space) {
		const free = formatBytes(space.available + bytes + space.trash, language);
		tail = space.trash > 0 ? s.freeAfterTrash(free, space.trashName) : s.freeAfter(free);
	}
	const head = s.count(count, all);
	return {
		bytes,
		total,
		detail: tail ? `${head} · ${tail}` : head,
		empty: n === 0,
		announce: s.announce(total, count, all),
		claude: claude.length
	};
}

/** One row of the confirmation per suggestion (D3). */
export type ConfirmRow = {
	title: string;
	path: string;
	text: string;
	detail?: string;
	bytes: number;
	/** A recommendation of Claude (add-ai-drive-analysis): the icon `sparkles` before the title. */
	claude?: boolean;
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

/** The name of a folder from its path, with either separator. */
function lastName(path: string): string {
	const parts = path.split(/[\\/]/).filter((p) => p !== '' && p !== '~');
	return parts.at(-1) ?? path;
}

/**
 * A Claude path as the screen shows it (add-ai-drive-analysis): `~/…` on macOS, as the backend
 * sends it; the full path on Windows, as the cards of the rules (`~\…` back to the home folder).
 */
export function claudePathOf(path: string, home: string | null | undefined): string {
	if (!home || !/^[A-Za-z]:\\/.test(home)) return path;
	if (/^~\\/.test(path)) return home.replace(/\\$/, '') + path.slice(1);
	if (path === '~') return home;
	return path;
}

export type ClaudeCardView = {
	key: string;
	node: NodeId;
	/** The name of the folder. */
	title: string;
	safety: Safety;
	badge: string;
	path: string;
	pathText: string;
	/** «Borrar», «Vaciar su contenido»…, or «Protegida: no se puede borrar»; none for «Revisar». */
	verb: string | undefined;
	reason: string;
	size: string;
	checked: boolean;
	/** No checkbox: protected (`locked`) or advice («Conservar», «Mover a otro disco»). */
	blocked: boolean;
	locked: boolean;
};

/** The cards of Claude's recommendations, in the order of the report (D7). */
export function claudeCardsOf(
	recs: readonly Recommendation[],
	selection: Selection,
	t: Messages,
	language: Language,
	home: string | null | undefined
): ClaudeCardView[] {
	return recs.map((rec) => {
		const path = claudePathOf(rec.path, home);
		return {
			key: claudeKey(rec.node),
			node: rec.node,
			title: lastName(rec.path),
			safety: rec.safety,
			badge: t.suggest.safety[rec.safety],
			path,
			pathText: truncateMiddle(path, PATH_CHARS),
			verb: rec.protected
				? t.ai.drive.protected
				: rec.action === 'review'
					? undefined
					: t.ai.action[rec.action],
			reason: rec.reason,
			size: formatBytes(rec.bytes, language),
			checked: isClaudeSelected(selection, rec),
			blocked: !claudeSelectable(rec),
			locked: rec.protected
		};
	});
}

/** One row of the confirmation per selected Claude recommendation, with its folder and size. */
export function claudeConfirmRows(
	selected: readonly Recommendation[],
	home: string | null | undefined
): ConfirmRow[] {
	return selected.map((rec) => {
		const path = claudePathOf(rec.path, home);
		return {
			title: lastName(rec.path),
			path,
			text: truncateMiddle(path, PATH_CHARS),
			bytes: rec.bytes,
			claude: true
		};
	});
}
