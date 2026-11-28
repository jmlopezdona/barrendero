import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	DRIVE_FIXTURES,
	MOCK_APP_INFO,
	MOCK_DRIVES_ERROR,
	MOCK_SAVE_SETTINGS_DETAIL,
	LANGUAGE_CHOICE_KEY,
	APPEARANCE_CHOICE_KEY,
	createMockBackend,
	languageFromEnvironment,
	storedAppearanceChoice,
	storedLanguageChoice
} from './mock.ts';
import { theme } from '#lib/design/theme.svelte.ts';
import type { Drive, DriveKind, DriveMedia } from './types.ts';

describe('mock backend', () => {
	it('appInfo returns the fixed mock data', async () => {
		const info = await createMockBackend().appInfo();
		expect(info).toEqual({
			name: 'Barrendero',
			version: '0.0.0-mock',
			os: 'mock',
			arch: 'web',
			homeDir: '/Users/jomalopez'
		});
	});

	it('appInfo returns a copy that callers cannot use to mutate the fixture', async () => {
		const info = await createMockBackend().appInfo();
		info.version = 'changed';
		expect(MOCK_APP_INFO.version).toBe('0.0.0-mock');
	});
});

describe('mock language (add-i18n-foundation, D7)', () => {
	it('?lang wins over the browser languages', () => {
		expect(languageFromEnvironment('?lang=en', ['es-ES'])).toBe('en');
		expect(languageFromEnvironment('?drives=windows&lang=es', ['en-US'])).toBe('es');
	});

	it('follows the browser languages without ?lang, with English as the fallback', () => {
		expect(languageFromEnvironment('', ['es-ES', 'en'])).toBe('es');
		expect(languageFromEnvironment('', ['de-DE'])).toBe('en');
		expect(languageFromEnvironment('?lang=fr', ['de-DE'])).toBe('en');
	});

	it('getLanguage answers with it', async () => {
		await expect(createMockBackend().getLanguage()).resolves.toMatch(/^(es|en)$/);
	});
});

/** A `localStorage` in memory, for the tests that run in Node. */
function memoryStorage(): Storage {
	const map = new Map<string, string>();
	return {
		get length() {
			return map.size;
		},
		clear: () => map.clear(),
		getItem: (key) => map.get(key) ?? null,
		key: (index) => [...map.keys()][index] ?? null,
		removeItem: (key) => void map.delete(key),
		setItem: (key, value) => void map.set(key, value)
	};
}

describe('mock language setting (add-language-setting, D8)', () => {
	let store: Storage;
	beforeEach(() => {
		store = memoryStorage();
		vi.stubGlobal('localStorage', store);
		vi.stubGlobal('window', {});
	});
	afterEach(() => vi.unstubAllGlobals());

	it('follows ?lang= as the system language until something is chosen', async () => {
		vi.stubGlobal('location', { search: '?lang=en' });
		const backend = createMockBackend();
		await expect(backend.getLanguageSetting()).resolves.toEqual({
			choice: 'system',
			active: 'en',
			system: 'en'
		});
		await expect(backend.getLanguage()).resolves.toBe('en');
	});

	it('a choice wins over ?lang= and is remembered', async () => {
		vi.stubGlobal('location', { search: '?lang=en' });
		await expect(createMockBackend().setLanguageChoice('es')).resolves.toBe('es');
		expect(store.getItem(LANGUAGE_CHOICE_KEY)).toBe('es');
		const next = createMockBackend();
		await expect(next.getLanguage()).resolves.toBe('es');
		await expect(next.setLanguageChoice('system')).resolves.toBe('en');
		expect(storedLanguageChoice(store)).toBe('system');
	});

	it('an unknown remembered value is «system»', () => {
		store.setItem(LANGUAGE_CHOICE_KEY, 'fr');
		expect(storedLanguageChoice(store)).toBe('system');
		expect(storedLanguageChoice(null)).toBe('system');
	});

	it('&langSaveFail applies the choice and rejects with saveFailed', async () => {
		vi.stubGlobal('location', { search: '?lang=es&langSaveFail' });
		const backend = createMockBackend();
		await expect(backend.setLanguageChoice('en')).rejects.toEqual({
			code: 'saveFailed',
			detail: MOCK_SAVE_SETTINGS_DETAIL
		});
		await expect(backend.getLanguage()).resolves.toBe('en');
		expect(store.getItem(LANGUAGE_CHOICE_KEY)).toBeNull();
		window.__barrenderoMock?.setLangSaveFail(false);
		await expect(backend.setLanguageChoice('en')).resolves.toBe('en');
		expect(store.getItem(LANGUAGE_CHOICE_KEY)).toBe('en');
	});

	it('openSettings plays «Ajustes…» of the app menu', async () => {
		vi.stubGlobal('location', { search: '' });
		const backend = createMockBackend();
		let opened = 0;
		const stop = await backend.onOpenSettings(() => (opened += 1));
		window.__barrenderoMock?.openSettings();
		stop();
		window.__barrenderoMock?.openSettings();
		expect(opened).toBe(1);
	});
});

const KINDS: DriveKind[] = ['internal', 'external', 'removable', 'network'];
const MEDIA: DriveMedia[] = ['ssd', 'hdd', 'unknown'];

/** JSON fixtures are cast to `Drive[]`; this checks they really match the generated type. */
function assertDrive(drive: Drive) {
	const keys = ['id', 'label', 'mountPoint', 'kind', 'media', 'fileSystem', 'isBoot', 'space'];
	expect(Object.keys(drive).sort()).toEqual(keys.sort());
	expect(typeof drive.id).toBe('string');
	expect(drive.id).toBe(drive.mountPoint);
	expect(drive.label === null || typeof drive.label === 'string').toBe(true);
	expect(KINDS).toContain(drive.kind);
	expect(MEDIA).toContain(drive.media);
	expect(typeof drive.isBoot).toBe('boolean');
	if (drive.space) {
		const { totalBytes, usedBytes, availableBytes } = drive.space;
		expect(usedBytes + availableBytes).toBe(totalBytes);
	}
}

describe('drive fixtures', () => {
	it.each(Object.entries(DRIVE_FIXTURES))('%s matches the Drive type', (_, drives) => {
		drives.forEach(assertDrive);
		expect(drives.filter((d) => d.isBoot).length).toBeLessThanOrEqual(1);
	});

	it('macos and windows reproduce the design data', () => {
		expect(DRIVE_FIXTURES.macos.map((d) => d.label)).toEqual([
			'Macintosh HD',
			'Samsung T7',
			'Backups'
		]);
		expect(DRIVE_FIXTURES.windows.map((d) => d.mountPoint)).toEqual(['C:\\', 'D:\\', 'E:\\']);
	});

	it('unresponsive has a drive without space', () => {
		expect(DRIVE_FIXTURES.unresponsive.some((d) => d.space === null)).toBe(true);
	});
});

describe('mock drive scenarios', () => {
	it('defaults to the macOS drives', async () => {
		const drives = await createMockBackend().listDrives();
		expect(drives).toEqual(DRIVE_FIXTURES.macos);
	});

	it.each(['windows', 'single', 'unresponsive', 'long-names', 'empty'])(
		'%s returns its fixture',
		async (name) => {
			expect(await createMockBackend(name).listDrives()).toEqual(DRIVE_FIXTURES[name]);
		}
	);

	it('error fails once and then answers', async () => {
		const backend = createMockBackend('error');
		await expect(backend.listDrives()).rejects.toThrow(MOCK_DRIVES_ERROR);
		expect(await backend.listDrives()).toEqual(DRIVE_FIXTURES.macos);
	});

	it('loading never answers', async () => {
		const settled = vi.fn();
		createMockBackend('loading').listDrives().then(settled, settled);
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(settled).not.toHaveBeenCalled();
	});

	it('returns copies that callers cannot use to mutate the fixtures', async () => {
		const drives = await createMockBackend().listDrives();
		drives[0].label = 'changed';
		expect(DRIVE_FIXTURES.macos[0].label).toBe('Macintosh HD');
	});

	it('setDrives notifies the listeners until they unsubscribe', async () => {
		vi.stubGlobal('window', {});
		const backend = createMockBackend('macos');
		const listener = vi.fn();
		const unlisten = await backend.onDrivesChanged(listener);

		window.__barrenderoMock!.setDrives('single');
		expect(listener).toHaveBeenLastCalledWith(DRIVE_FIXTURES.single);
		expect(await backend.listDrives()).toEqual(DRIVE_FIXTURES.single);

		unlisten();
		window.__barrenderoMock!.setDrives([]);
		expect(listener).toHaveBeenCalledTimes(1);
		vi.unstubAllGlobals();
	});
});

describe('mock permissions (add-permissions-onboarding)', () => {
	const actions = () => window.__barrenderoMockActions ?? [];
	beforeEach(() => vi.stubGlobal('window', {}));
	afterEach(() => vi.unstubAllGlobals());

	it('macOS: granted by default, missing or unknown with ?perm=', async () => {
		expect(await createMockBackend('macos', {}).checkPermissions()).toEqual({
			os: 'macos',
			fullDiskAccess: 'granted'
		});
		expect(await createMockBackend('macos', { perm: 'missing' }).checkPermissions()).toEqual({
			os: 'macos',
			fullDiskAccess: 'missing'
		});
		expect(await createMockBackend('macos', { perm: 'unknown' }).checkPermissions()).toEqual({
			os: 'macos',
			fullDiskAccess: 'unknown'
		});
	});

	it('Windows: elevated by default, not with ?perm=missing', async () => {
		expect(await createMockBackend('windows', {}).checkPermissions()).toEqual({
			os: 'windows',
			elevated: true
		});
		expect(await createMockBackend('windows', { perm: 'missing' }).checkPermissions()).toEqual({
			os: 'windows',
			elevated: false
		});
	});

	it('granting the permission meanwhile changes the next check', async () => {
		const backend = createMockBackend('macos', { perm: 'missing' });
		window.__barrenderoMock!.setPermissions('granted');
		expect(await backend.checkPermissions()).toEqual({ os: 'macos', fullDiskAccess: 'granted' });
	});

	it('opens System Settings only on macOS, and can fail', async () => {
		window.__barrenderoMockActions = [];
		await createMockBackend('macos', { perm: 'missing' }).openPermissionSettings();
		expect(actions().map((a) => a.action)).toEqual(['openPermissionSettings']);
		await expect(createMockBackend('windows', {}).openPermissionSettings()).rejects.toEqual({
			code: 'notSupported'
		});
		await expect(
			createMockBackend('macos', { perm: 'missing', permFail: 'settings' }).openPermissionSettings()
		).rejects.toMatchObject({ code: 'failed' });
	});

	it('relaunches as administrator only on Windows without elevation', async () => {
		window.__barrenderoMockActions = [];
		await createMockBackend('windows', { perm: 'missing' }).relaunchElevated();
		expect(actions().map((a) => a.action)).toEqual(['relaunchElevated']);
		await expect(createMockBackend('windows', {}).relaunchElevated()).rejects.toEqual({
			code: 'alreadyElevated'
		});
		await expect(createMockBackend('macos', {}).relaunchElevated()).rejects.toEqual({
			code: 'notSupported'
		});
		await expect(
			createMockBackend('windows', { perm: 'missing', permFail: 'cancelled' }).relaunchElevated()
		).rejects.toEqual({ code: 'cancelled' });
	});
});

describe('mock appearance setting (add-light-theme, D8)', () => {
	let store: Storage;
	beforeEach(() => {
		store = memoryStorage();
		vi.stubGlobal('localStorage', store);
		vi.stubGlobal('window', {});
	});
	afterEach(() => {
		theme.simulateSystem(null);
		theme.setChoice('system');
		vi.unstubAllGlobals();
	});

	it('starts with «system» and remembers a choice', async () => {
		vi.stubGlobal('location', { search: '' });
		await expect(createMockBackend().getAppearanceSetting()).resolves.toBe('system');
		await createMockBackend().setAppearanceChoice('light');
		expect(store.getItem(APPEARANCE_CHOICE_KEY)).toBe('light');
		await expect(createMockBackend().getAppearanceSetting()).resolves.toBe('light');
	});

	it('an unknown remembered value is «system»', () => {
		store.setItem(APPEARANCE_CHOICE_KEY, 'sepia');
		expect(storedAppearanceChoice(store)).toBe('system');
		expect(storedAppearanceChoice(null)).toBe('system');
	});

	it('?theme= plays the system and setSystemTheme changes it', () => {
		vi.stubGlobal('location', { search: '?theme=light' });
		createMockBackend();
		expect(theme.current).toBe('light');
		window.__barrenderoMock?.setSystemTheme('dark');
		expect(theme.current).toBe('dark');
		// A fixed choice wins over the system.
		theme.setChoice('light');
		expect(theme.current).toBe('light');
	});

	it('&settingsSaveFail (and &langSaveFail) applies nothing to the file and rejects', async () => {
		for (const search of ['?settingsSaveFail', '?langSaveFail']) {
			vi.stubGlobal('location', { search });
			const backend = createMockBackend();
			await expect(backend.setAppearanceChoice('dark')).rejects.toEqual({
				code: 'saveFailed',
				detail: MOCK_SAVE_SETTINGS_DETAIL
			});
			await expect(backend.getAppearanceSetting()).resolves.toBe('dark');
			expect(store.getItem(APPEARANCE_CHOICE_KEY)).toBeNull();
		}
	});
});
