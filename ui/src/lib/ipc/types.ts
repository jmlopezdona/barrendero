import type {
	AppInfo_Serialize as AppInfo,
	Crumb,
	DriveKind,
	DriveMedia,
	DriveSpace,
	Kind,
	Language,
	NodeDetail,
	NodeId,
	Drive_Serialize as Drive,
	ScanEvent,
	ScanFailed,
	ScanFailure,
	ScanFinished,
	ScanFolder,
	ScanProgress,
	ScanStarted,
	StartScanError,
	TreeError,
	TreeSummary,
	View_Serialize as View,
	ViewNode_Serialize as ViewNode
} from './bindings.ts';

/**
 * `AppInfo`, `Drive`, `View` and `ViewNode` are the shapes Rust serializes (`*_Serialize` in the
 * generated bindings).
 */
export type {
	AppInfo,
	Crumb,
	Drive,
	DriveKind,
	DriveMedia,
	DriveSpace,
	Kind,
	Language,
	NodeDetail,
	NodeId,
	ScanEvent,
	ScanFailed,
	ScanFailure,
	ScanFinished,
	ScanFolder,
	ScanProgress,
	ScanStarted,
	StartScanError,
	TreeError,
	TreeSummary,
	View,
	ViewNode
};

/**
 * Contract between the UI and the backend. One method per IPC command or event.
 * Implemented by the real Tauri backend (`tauri.ts`) and the simulated one (`mock.ts`).
 */
export interface Backend {
	/** Diagnostic command: application name, version and platform. */
	appInfo(): Promise<AppInfo>;
	/** Interface language: the OS's, if it is Spanish or English; otherwise English (RNF-9). */
	getLanguage(): Promise<Language>;
	/** Mounted drives, boot drive first. Rejects with the OS message if they cannot be listed. */
	listDrives(): Promise<Drive[]>;
	/** Calls `listener` with the whole list whenever it changes (`drives://changed`). */
	onDrivesChanged(listener: (drives: Drive[]) => void): Promise<() => void>;
	/**
	 * Starts scanning a drive and resolves with the scan id. `onEvent` receives, in order, one
	 * `started`, any number of `progress` and one `finished` or `failed`. Rejects with a
	 * `StartScanError` code (the UI writes the text) if the drive is gone, does not respond or
	 * another scan is running.
	 */
	startScan(driveId: string, onEvent: (event: ScanEvent) => void): Promise<number>;
	/** Stops a running scan: it ends with `finished` and `complete: false`. */
	cancelScan(scanId: number): Promise<void>;
	/** Releases the tree of a scan (and stops it, without keeping it, if it is still running). */
	closeScan(scanId: number): Promise<void>;
	/**
	 * Totals of the tree of a finished scan. The three tree reads reject with a `TreeError` code
	 * (`{ code: 'scanNotOpen' }`…) that the UI writes in its language.
	 */
	getTreeSummary(scanId: number): Promise<TreeSummary>;
	/**
	 * Visible blocks from `focus` down, `depth` levels (2 to 5), leaving out the ones narrower than
	 * `minFraction` of the focus (at least 0.003). Flat, by level and then by `offset`.
	 */
	getView(scanId: number, focus: NodeId, depth: number, minFraction: number): Promise<View>;
	/** Details of one folder or large file, with its full path. */
	getNode(scanId: number, node: NodeId): Promise<NodeDetail>;
}

export type BackendKind = 'tauri' | 'mock';
