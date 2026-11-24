import type { AppInfo, Backend } from './types.ts';

/** Fixed data returned by the simulated backend. */
export const MOCK_APP_INFO: AppInfo = {
	name: 'Barrendero',
	version: '0.0.0-mock',
	os: 'mock',
	arch: 'web'
};

/**
 * Simulated backend used in the browser (`pnpm dev`), in Playwright and when forced with
 * `VITE_BACKEND=mock`. Later changes load trees from `ui/fixtures/*.json`.
 */
export function createMockBackend(): Backend {
	return {
		async appInfo() {
			return { ...MOCK_APP_INFO };
		}
	};
}
