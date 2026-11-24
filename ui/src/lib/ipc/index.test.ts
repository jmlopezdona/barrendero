import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
	vi.resetModules();
});

describe('getBackend', () => {
	it('returns the mock backend outside Tauri', async () => {
		const { getBackend, currentBackendKind } = await import('./index.ts');
		expect(currentBackendKind()).toBe('mock');
		expect((await (await getBackend()).appInfo()).version).toBe('0.0.0-mock');
	});

	it('detects Tauri through window.__TAURI_INTERNALS__', async () => {
		vi.stubGlobal('window', { __TAURI_INTERNALS__: {} });
		const { currentBackendKind } = await import('./index.ts');
		expect(currentBackendKind()).toBe('tauri');
	});

	it('VITE_BACKEND=mock overrides Tauri detection', async () => {
		vi.stubGlobal('window', { __TAURI_INTERNALS__: {} });
		vi.stubEnv('VITE_BACKEND', 'mock');
		const { currentBackendKind } = await import('./index.ts');
		expect(currentBackendKind()).toBe('mock');
	});
});
