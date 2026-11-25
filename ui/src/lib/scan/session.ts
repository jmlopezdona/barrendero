// Results of the scans of this session, for the provisional results screen (add-scan-progress,
// D7). Only in memory: after a reload there is nothing, and the screen says so. 1.4 replaces it
// with `get_view` / `get_node` on the tree that the backend keeps.

export interface ScanResult {
	scanId: number;
	/** Drive name, as shown to the user («Macintosh HD»). */
	drive: string;
	complete: boolean;
	bytes: number;
	files: number;
	dirs: number;
	unreadable: number;
}

const results = new Map<number, ScanResult>();

export function rememberResult(result: ScanResult): void {
	results.set(result.scanId, result);
}

export function scanResult(scanId: number): ScanResult | undefined {
	return results.get(scanId);
}

export function forgetResult(scanId: number): void {
	results.delete(scanId);
}
