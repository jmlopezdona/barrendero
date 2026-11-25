import type {
	AppInfo_Serialize as AppInfo,
	DriveKind,
	DriveMedia,
	DriveSpace,
	Drive_Serialize as Drive,
	ScanEvent,
	ScanFailed,
	ScanFailure,
	ScanFinished,
	ScanFolder,
	ScanProgress,
	ScanStarted
} from './bindings.ts';

/**
 * `AppInfo` and `Drive` are the shapes Rust serializes (`*_Serialize` in the generated bindings).
 */
export type {
	AppInfo,
	Drive,
	DriveKind,
	DriveMedia,
	DriveSpace,
	ScanEvent,
	ScanFailed,
	ScanFailure,
	ScanFinished,
	ScanFolder,
	ScanProgress,
	ScanStarted
};

/**
 * Contract between the UI and the backend. One method per IPC command or event.
 * Implemented by the real Tauri backend (`tauri.ts`) and the simulated one (`mock.ts`).
 */
export interface Backend {
	/** Diagnostic command: application name, version and platform. */
	appInfo(): Promise<AppInfo>;
	/** Mounted drives, boot drive first. Rejects with the OS message if they cannot be listed. */
	listDrives(): Promise<Drive[]>;
	/** Calls `listener` with the whole list whenever it changes (`drives://changed`). */
	onDrivesChanged(listener: (drives: Drive[]) => void): Promise<() => void>;
	/**
	 * Starts scanning a drive and resolves with the scan id. `onEvent` receives, in order, one
	 * `started`, any number of `progress` and one `finished` or `failed`. Rejects (with a message
	 * for the user) if the drive is gone, does not respond or another scan is running.
	 */
	startScan(driveId: string, onEvent: (event: ScanEvent) => void): Promise<number>;
	/** Stops a running scan: it ends with `finished` and `complete: false`. */
	cancelScan(scanId: number): Promise<void>;
	/** Releases the tree of a scan (and stops it, without keeping it, if it is still running). */
	closeScan(scanId: number): Promise<void>;
}

export type BackendKind = 'tauri' | 'mock';
