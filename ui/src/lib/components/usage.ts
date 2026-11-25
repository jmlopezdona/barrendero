// Segments of the drive usage bar (add-base-components, D4). Pure logic, tested in usage.test.ts.
// Segments are disjoint and always drawn in the order used → in the Trash → marked → free (RF-DEL-9).

/** Usage above this percentage (strictly) switches the simple bar to its warning colour. */
export const WARNING_THRESHOLD = 85;

export type UsageInput = {
	/** Capacity of the drive, in bytes. */
	total: number;
	/** Used space not in the Trash and not marked, in bytes. */
	used: number;
	/** Space taken by items in the Trash, in bytes. */
	trash?: number;
	/** Space of the items marked for deletion, in bytes. */
	marked?: number;
};

export type UsageSegments = {
	/** Percentages of the bar width (0–100); `free` is what is left. */
	used: number;
	trash: number;
	marked: number;
	free: number;
	/** Used + Trash + marked share above WARNING_THRESHOLD. */
	isWarning: boolean;
};

const finite = (n: number | undefined) => (Number.isFinite(n) ? (n as number) : 0);

/**
 * Splits the bar into percentages. Each segment is clamped between 0 and what is left of the
 * bar, so wrong inputs (negative values, a sum above the capacity, a zero capacity) never
 * overflow it.
 */
export function usageSegments({ total, used, trash, marked }: UsageInput): UsageSegments {
	const capacity = finite(total);
	if (capacity <= 0) return { used: 0, trash: 0, marked: 0, free: 100, isWarning: false };

	let left = 100;
	const take = (bytes: number | undefined) => {
		const pct = Math.min(Math.max((finite(bytes) / capacity) * 100, 0), left);
		left -= pct;
		return pct;
	};
	const segments = { used: take(used), trash: take(trash), marked: take(marked) };
	const occupied = 100 - left;
	return { ...segments, free: left, isWarning: occupied > WARNING_THRESHOLD };
}
