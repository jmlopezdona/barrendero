import macos from '../../../fixtures/suggestions/macos.json' with { type: 'json' };
import windows from '../../../fixtures/suggestions/windows.json' with { type: 'json' };
import type { MockTree } from './mock-tree.ts';
import type { Group, NodeId, Safety, Suggestion, SuggestionList } from './types.ts';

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
	paths: string[];
	olderThanDays: number | null;
}

/** Suggestions of `ui/fixtures/suggestions/`, by system. JSON types `group` as `string`. */
export const SUGGESTION_FIXTURES = {
	macos: macos.suggestions,
	windows: windows.suggestions
} as Record<'macos' | 'windows', SuggestionFixture[]>;

/** The fixture of the system of a tree: Windows for `C:\…`. */
export function suggestionFixtureFor(rootPath: string): SuggestionFixture[] {
	return /^[A-Za-z]:\\/.test(rootPath) ? SUGGESTION_FIXTURES.windows : SUGGESTION_FIXTURES.macos;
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
		const found = entry.paths
			.map((path) => ({ path, id: tree.find(path) }))
			.filter((f): f is { path: string; id: NodeId } => f.id !== null)
			.map((f) => ({ ...f, bytes: tree.detail(f.id).bytes }))
			.sort((a, b) => b.bytes - a.bytes);
		if (found.length === 0) continue;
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
			olderThanDays: entry.olderThanDays
		});
	}
	items.sort((a, b) => b.bytes - a.bytes || (a.rule < b.rule ? -1 : 1));
	return { generation: tree.generation, items };
}
