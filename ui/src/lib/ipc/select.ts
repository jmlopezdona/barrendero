import type { BackendKind } from './types.ts';

export interface SelectionEnv {
	/** Value of `import.meta.env.VITE_BACKEND`. */
	forced?: string;
	/** Whether the page runs inside a Tauri webview (`window.__TAURI_INTERNALS__` exists). */
	insideTauri: boolean;
}

/** Chooses the backend: `VITE_BACKEND=mock` always wins; otherwise Tauri if available, else mock. */
export function selectBackendKind({ forced, insideTauri }: SelectionEnv): BackendKind {
	if (forced === 'mock') return 'mock';
	return insideTauri ? 'tauri' : 'mock';
}

export function isInsideTauri(): boolean {
	return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}
