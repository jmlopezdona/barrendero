// What the backend checks on the analysis of a whole drive (add-ai-drive-analysis, D3 and D4),
// ported for the simulated backend and tested with the same cases as the core
// (`ai::drop_rule_overlaps`, `ai::drive_drift`). The real app never runs this: the backend sends
// the analysis already checked.

/** Something of the tree with its full path and size. */
export type Placed = { path: string; bytes: number };

function under(path: string, folder: string, separator: string): boolean {
	if (path === folder) return true;
	return path.startsWith(folder.endsWith(separator) ? folder : folder + separator);
}

/**
 * The recommendations that do not repeat a suggestion of the rules (D3), and how many were
 * dropped: one goes if it is a node of a suggestion, is inside one, or holds nodes of suggestions
 * that make up more than half of its size.
 */
export function dropRuleOverlaps<T extends Placed>(
	recommendations: readonly T[],
	ruleNodes: readonly Placed[],
	separator: '/' | '\\'
): { kept: T[]; dropped: number } {
	const kept = recommendations.filter((rec) => {
		if (ruleNodes.some((node) => under(rec.path, node.path, separator))) return false;
		const held = ruleNodes
			.filter((node) => under(node.path, rec.path, separator))
			.reduce((sum, node) => sum + node.bytes, 0);
		return held * 2 <= rec.bytes;
	});
	return { kept, dropped: recommendations.length - kept.length };
}

/** More than this share of the space used then… */
export const DRIVE_DRIFT_SHARE = 0.05;
/** …or more than this many bytes: the drive changed a lot since Claude analyzed it (D4). */
export const DRIVE_DRIFT_BYTES = 10_000_000_000;

/** How much the space used changed since the analysis (`now − then`), if it changed a lot. */
export function driveDrift(usedAtAsk: number, usedNow: number): number | null {
	const change = Math.abs(usedNow - usedAtAsk);
	if (change > usedAtAsk * DRIVE_DRIFT_SHARE || change > DRIVE_DRIFT_BYTES) {
		return usedNow - usedAtAsk;
	}
	return null;
}
