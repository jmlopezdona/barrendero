import { describe, expect, it } from 'vitest';
import { DISMISSED_KEY, bannerState, dismiss, isDismissed } from './banner.ts';

describe('Full Disk Access banner (add-permissions-onboarding)', () => {
	it('only macOS without the permission shows it', () => {
		const missing = { os: 'macos', fullDiskAccess: 'missing' } as const;
		expect(bannerState(missing, false, false)).toBe('ask');
		expect(bannerState({ os: 'macos', fullDiskAccess: 'granted' }, false, false)).toBe('hidden');
		expect(bannerState({ os: 'macos', fullDiskAccess: 'unknown' }, false, false)).toBe('hidden');
		expect(bannerState({ os: 'windows', elevated: false }, false, false)).toBe('hidden');
		expect(bannerState(null, false, false)).toBe('hidden');
	});

	it('after opening System Settings without the permission applied, it offers to reopen', () => {
		expect(bannerState({ os: 'macos', fullDiskAccess: 'missing' }, false, true)).toBe('reopen');
		expect(bannerState({ os: 'macos', fullDiskAccess: 'granted' }, false, true)).toBe('hidden');
	});

	it('«Ahora no» hides it and is remembered', () => {
		const store = new Map<string, string>();
		const storage = {
			getItem: (key: string) => store.get(key) ?? null,
			setItem: (key: string, value: string) => void store.set(key, value)
		};
		expect(isDismissed(storage)).toBe(false);
		dismiss(storage);
		expect(store.get(DISMISSED_KEY)).toBe('1');
		expect(isDismissed(storage)).toBe(true);
		expect(bannerState({ os: 'macos', fullDiskAccess: 'missing' }, true, false)).toBe('hidden');
	});

	it('without storage nothing is remembered and nothing fails', () => {
		expect(isDismissed(null)).toBe(false);
		expect(() => dismiss(null)).not.toThrow();
	});
});
