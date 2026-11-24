interface ImportMetaEnv {
	/** Set to `mock` to force the simulated backend, even inside Tauri. */
	readonly VITE_BACKEND?: string;
}

interface ImportMeta {
	readonly env: ImportMetaEnv;
}
