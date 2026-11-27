import macos from '../../../fixtures/suggestions/macos.json' with { type: 'json' };
import windows from '../../../fixtures/suggestions/windows.json' with { type: 'json' };
import macosExcluded from '../../../fixtures/suggestions/macos-excluded.json' with { type: 'json' };
import windowsExcluded from '../../../fixtures/suggestions/windows-excluded.json' with { type: 'json' };
import type { MockTree } from './mock-tree.ts';
import type { Excluded, Group, NodeId, Safety, Suggestion, SuggestionList } from './types.ts';

/**
 * One simulated suggestion (add-suggestion-rules, D6): a rule of `rules/suggestions.toml` and the
 * paths of the tree it would delete. The mock does not repeat the rules: the fixtures name the
 * nodes, and their size, count and common folder come from the simulated tree, so a deletion
 * shows up by itself.
 */
export interface SuggestionFixture {
	rule: string;
	group: Group;
	safety: Safety;
	/** The nodes it would delete; none for a rule with nothing to delete. */
	paths?: string[];
	/** For a rule with nothing to delete (add-suggestion-exclusions, D5): the folder it found. */
	folder?: string;
	olderThanDays: number | null;
	/** What the rule left out, as is: the mock does not compute it from the tree. */
	excluded?: Excluded;
}

/** Nothing left out. */
export const NOTHING_EXCLUDED: Excluded = { unreadable: 0, protected: 0, protectedBytes: 0 };

/** The smallest total worth suggesting (`DEFAULT_MIN_BYTES` of the core). */
const MIN_BYTES = 50_000_000;

/** Suggestions of `ui/fixtures/suggestions/`, by system. JSON types `group` as `string`. */
export const SUGGESTION_FIXTURES = {
	macos: macos.suggestions,
	windows: windows.suggestions
} as Record<'macos' | 'windows', SuggestionFixture[]>;

/** With exclusions (`?suggest=excluded`, add-suggestion-exclusions, D5). */
export const EXCLUDED_SUGGESTION_FIXTURES = {
	macos: macosExcluded.suggestions,
	windows: windowsExcluded.suggestions
} as Record<'macos' | 'windows', SuggestionFixture[]>;

/** The fixture of the system of a tree: Windows for `C:\…`; with exclusions if `excluded`. */
export function suggestionFixtureFor(rootPath: string, excluded = false): SuggestionFixture[] {
	const fixtures = excluded ? EXCLUDED_SUGGESTION_FIXTURES : SUGGESTION_FIXTURES;
	return /^[A-Za-z]:\\/.test(rootPath) ? fixtures.windows : fixtures.macos;
}

/** Whether what a rule left out is worth a suggestion without nodes (as `finish` in the core). */
function worthTelling(excluded: Excluded): boolean {
	return excluded.unreadable > 0 || excluded.protectedBytes >= MIN_BYTES;
}

/** The deepest folder holding every path (the paths themselves for one). */
function commonPath(paths: string[], separator: string, rootPath: string): string {
	const split = paths.map((path) => path.split(separator));
	let common = split[0];
	for (const parts of split.slice(1)) {
		let i = 0;
		while (i < common.length && i < parts.length && common[i] === parts[i]) i += 1;
		common = common.slice(0, i);
	}
	const joined = common.join(separator);
	return joined.length >= rootPath.length ? joined : rootPath;
}

/** What the core's `get_suggestions` would answer for `tree`, from `fixture`. Largest first. */
export function suggestionsFor(tree: MockTree, fixture: SuggestionFixture[]): SuggestionList {
	const separator = /^[A-Za-z]:\\/.test(tree.rootPath) ? '\\' : '/';
	const items: Suggestion[] = [];
	for (const entry of fixture) {
		const excluded = entry.excluded ?? NOTHING_EXCLUDED;
		const paths = entry.paths ?? [];
		const found = paths
			.map((path) => ({ path, id: tree.find(path) }))
			.filter((f): f is { path: string; id: NodeId } => f.id !== null)
			.map((f) => ({ ...f, bytes: tree.detail(f.id).bytes }))
			.sort((a, b) => b.bytes - a.bytes);
		if (found.length === 0) {
			// Nothing to delete: a suggestion that only says what was left out (D3).
			const folders = entry.folder ? [entry.folder] : paths;
			if (folders.length > 0 && worthTelling(excluded)) {
				items.push({
					rule: entry.rule,
					group: entry.group,
					safety: entry.safety,
					nodes: [],
					bytes: 0,
					folders: folders.length,
					commonPath: commonPath(folders, separator, tree.rootPath),
					olderThanDays: entry.olderThanDays,
					excluded
				});
			}
			continue;
		}
		items.push({
			rule: entry.rule,
			group: entry.group,
			safety: entry.safety,
			nodes: found.map((f) => f.id),
			bytes: found.reduce((sum, f) => sum + f.bytes, 0),
			folders: found.length,
			commonPath: commonPath(
				found.map((f) => f.path),
				separator,
				tree.rootPath
			),
			olderThanDays: entry.olderThanDays,
			excluded
		});
	}
	// Those with nodes first, largest first; then those without, by rule.
	items.sort(
		(a, b) =>
			Number(a.nodes.length === 0) - Number(b.nodes.length === 0) ||
			b.bytes - a.bytes ||
			(a.rule < b.rule ? -1 : 1)
	);
	return { generation: tree.generation, items };
}
