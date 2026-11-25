import longNames from '../../../fixtures/drives/long-names.json' with { type: 'json' };
import macos from '../../../fixtures/drives/macos.json' with { type: 'json' };
import single from '../../../fixtures/drives/single.json' with { type: 'json' };
import unresponsive from '../../../fixtures/drives/unresponsive.json' with { type: 'json' };
import windows from '../../../fixtures/drives/windows.json' with { type: 'json' };
import type { AppInfo, Backend, Drive } from './types.ts';

/** Fixed data returned by the simulated backend. */
export const MOCK_APP_INFO: AppInfo = {
	name: 'Barrendero',
	version: '0.0.0-mock',
	os: 'mock',
	arch: 'web'
};

/**
 * Drive lists in `ui/fixtures/drives/`. JSON imports type `kind` as `string`, so they are cast
 * here and checked against the generated types by `mock.test.ts`.
 */
export const DRIVE_FIXTURES = {
	macos,
	windows,
	single,
	unresponsive,
	'long-names': longNames,
	empty: []
} as Record<string, Drive[]>;

export const MOCK_DRIVES_ERROR = 'No se pudo consultar el sistema de ficheros (os error 5)';

/** Hooks for the browser and Playwright to simulate what only the real OS can do. */
export interface MockControls {
	/** Replaces the drive list and notifies `onDrivesChanged`, like `drives://changed`. */
	setDrives(next: Drive[] | string): void;
}

declare global {
	interface Window {
		__barrenderoMock?: MockControls;
	}
}

function scenarioFromUrl(): string {
	if (typeof location === 'undefined') return 'macos';
	return new URLSearchParams(location.search).get('drives') ?? 'macos';
}

function fixture(name: string): Drive[] {
	return structuredClone(DRIVE_FIXTURES[name] ?? DRIVE_FIXTURES.macos);
}

/**
 * `scenario` comes from `?drives=<scenario>` in the URL: a fixture name (default `macos`),
 * `loading` (never answers, for the skeleton) or `error` (the first call fails and the next ones
 * answer with `macos`, to try «Reintentar»).
 *
 * Simulated backend used in the browser (`pnpm dev`), in Playwright and when forced with
 * `VITE_BACKEND=mock`. Drives come from `ui/fixtures/drives/`.
 */
export function createMockBackend(scenario: string = scenarioFromUrl()): Backend {
	let drives = fixture(scenario);
	let failNext = scenario === 'error';
	const listeners = new Set<(drives: Drive[]) => void>();

	const controls: MockControls = {
		setDrives(next) {
			drives = typeof next === 'string' ? fixture(next) : structuredClone(next);
			for (const listener of listeners) listener(structuredClone(drives));
		}
	};
	if (typeof window !== 'undefined') window.__barrenderoMock = controls;

	return {
		async appInfo() {
			return { ...MOCK_APP_INFO };
		},
		listDrives() {
			if (scenario === 'loading') return new Promise<Drive[]>(() => {});
			if (failNext) {
				failNext = false;
				return Promise.reject(new Error(MOCK_DRIVES_ERROR));
			}
			return Promise.resolve(structuredClone(drives));
		},
		async onDrivesChanged(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		}
	};
}
