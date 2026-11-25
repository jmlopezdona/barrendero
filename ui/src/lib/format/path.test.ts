import { describe, expect, it } from 'vitest';
import { isWindowsPath, truncateMiddle } from './path.ts';

describe('paths', () => {
	it('tells Windows paths apart', () => {
		expect(isWindowsPath('C:\\Users')).toBe(true);
		expect(isWindowsPath('\\\\server\\share')).toBe(true);
		expect(isWindowsPath('/Volumes/Casos extremos')).toBe(false);
	});

	it('cuts long paths in the middle, keeping the start and the last folder', () => {
		const path =
			'/Users/jomalopez/Library/Developer/CoreSimulator/Devices/4F1C2B7E-93A0-4D5C-8E61-0B2F7A9C1D34/data/Containers';
		const short = truncateMiddle(path, 80);
		expect([...short].length).toBeLessThanOrEqual(80);
		expect(short.startsWith('/Users/jomalopez/Library/Developer')).toBe(true);
		expect(short.endsWith('…/data/Containers')).toBe(true);
		expect(truncateMiddle('/a/b', 80)).toBe('/a/b');

		const win = truncateMiddle(
			'C:\\Users\\jomalopez\\AppData\\Local\\Packages\\Microsoft.WindowsTerminal_8wekyb3d8bbwe\\LocalCache',
			60
		);
		expect(win.startsWith('C:\\Users')).toBe(true);
		expect(win.endsWith('…\\LocalCache')).toBe(true);
		expect([...win].length).toBeLessThanOrEqual(60);

		const longLast = truncateMiddle(`/a/${'x'.repeat(100)}`, 20);
		expect([...longLast].length).toBe(20);
		expect(longLast.startsWith('…')).toBe(true);
	});
});
