// When each scan of this session finished (add-icicle-explorer, D5), for «Analizado hace…».
// Kept in sessionStorage so it survives a reload of the window; after closing the app it is gone
// until add-scan-cache (3.3) stores the date with the scan.

const key = (scanId: number) => `barrendero.scan-time.${scanId}`;

export function rememberScanTime(scanId: number, at: number = Date.now()): void {
	try {
		sessionStorage.setItem(key(scanId), String(at));
	} catch {
		// Without storage the header just leaves out «hace…».
	}
}

export function scanTime(scanId: number): number | undefined {
	try {
		const value = Number(sessionStorage.getItem(key(scanId)));
		return Number.isFinite(value) && value > 0 ? value : undefined;
	} catch {
		return undefined;
	}
}
