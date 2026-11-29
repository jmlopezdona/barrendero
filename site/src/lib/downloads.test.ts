import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { NO_DOWNLOADS, pickDownloads, type ApiRelease } from './downloads.ts';

const fixture = (name: string): ApiRelease[] =>
	JSON.parse(
		readFileSync(new URL(`../../fixtures/releases/${name}.json`, import.meta.url), 'utf8')
	);

const DOWNLOAD = 'https://github.com/jmlopezdona/barrendero/releases/download';

describe('pickDownloads', () => {
	it('offers both installers of a published beta', () => {
		expect(pickDownloads(fixture('beta'))).toEqual({
			version: '0.9.0',
			prerelease: true,
			releaseUrl: 'https://github.com/jmlopezdona/barrendero/releases/tag/v0.9.0',
			macos: `${DOWNLOAD}/v0.9.0/Barrendero_0.9.0_macos_universal.dmg`,
			windows: `${DOWNLOAD}/v0.9.0/Barrendero_0.9.0_windows_x64-setup.exe`
		});
	});

	it('never counts a draft, even a newer one', () => {
		const downloads = pickDownloads(fixture('draft-newer'));
		expect(downloads.version).toBe('0.9.0');
		expect(downloads.macos).toContain('/v0.9.0/');
	});

	it('offers nothing without releases', () => {
		expect(pickDownloads(fixture('none'))).toEqual(NO_DOWNLOADS);
		expect(pickDownloads(fixture('draft-newer').filter((r) => r.draft))).toEqual(NO_DOWNLOADS);
	});

	it('leaves out the OS whose installer is missing', () => {
		const downloads = pickDownloads(fixture('mac-only'));
		expect(downloads.macos).toContain('_macos_universal.dmg');
		expect(downloads.windows).toBeNull();
	});

	it('takes the latest release and only the installers with the expected names', () => {
		const downloads = pickDownloads(fixture('other-assets'));
		expect(downloads).toMatchObject({ version: '1.0.0', prerelease: false });
		expect(downloads.macos).toBeNull();
		expect(downloads.windows).toBeNull();
	});

	it('orders by publication date, not by position', () => {
		const releases = fixture('other-assets').reverse();
		expect(pickDownloads(releases).version).toBe('1.0.0');
	});
});
