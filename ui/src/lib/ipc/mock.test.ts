import { describe, expect, it } from 'vitest';
import { MOCK_APP_INFO, createMockBackend } from './mock.ts';

describe('mock backend', () => {
	it('appInfo returns the fixed mock data', async () => {
		const info = await createMockBackend().appInfo();
		expect(info).toEqual({ name: 'Barrendero', version: '0.0.0-mock', os: 'mock', arch: 'web' });
	});

	it('appInfo returns a copy that callers cannot use to mutate the fixture', async () => {
		const info = await createMockBackend().appInfo();
		info.version = 'changed';
		expect(MOCK_APP_INFO.version).toBe('0.0.0-mock');
	});
});
