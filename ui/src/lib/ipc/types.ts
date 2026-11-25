import type {
	AppInfo,
	DriveKind,
	DriveMedia,
	DriveSpace,
	Drive_Serialize as Drive
} from './bindings.ts';

/** `Drive` is the shape Rust serializes (`Drive_Serialize` in the generated bindings). */
export type { AppInfo, Drive, DriveKind, DriveMedia, DriveSpace };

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
}

export type BackendKind = 'tauri' | 'mock';
