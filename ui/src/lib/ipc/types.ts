import type { AppInfo } from './bindings.ts';

export type { AppInfo };

/**
 * Contract between the UI and the backend. One method per IPC command.
 * Implemented by the real Tauri backend (`tauri.ts`) and the simulated one (`mock.ts`).
 */
export interface Backend {
	/** Diagnostic command: application name, version and platform. */
	appInfo(): Promise<AppInfo>;
}

export type BackendKind = 'tauri' | 'mock';
