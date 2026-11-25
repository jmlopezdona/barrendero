import { describe, expect, it } from 'vitest';
import { DRIVE_FIXTURES } from '#lib/ipc/mock.ts';
import { driveChanges } from './changes.ts';

const { macos, single, windows } = DRIVE_FIXTURES;

describe('driveChanges (spec «Actualizar al conectar o desconectar»)', () => {
	it('announces a disconnected drive', () => {
		const after = macos.filter((d) => d.label !== 'Samsung T7');
		expect(driveChanges(macos, after)).toEqual([
			{
				kind: 'disconnected',
				id: '/Volumes/Samsung T7',
				message: 'Se ha desconectado «Samsung T7»'
			}
		]);
	});

	it('announces a connected drive with its display name', () => {
		const usb = windows[2];
		expect(driveChanges(windows.slice(0, 2), windows)).toEqual([
			{ kind: 'connected', id: 'E:\\', message: `Se ha conectado «USB (E:)»` }
		]);
		expect(usb.mountPoint).toBe('E:\\');
	});

	it('lists every drive that appears or disappears', () => {
		expect(driveChanges(single, macos).map((c) => c.kind)).toEqual(['connected', 'connected']);
		expect(driveChanges(macos, single).map((c) => c.kind)).toEqual([
			'disconnected',
			'disconnected'
		]);
	});

	it('says nothing when only the space changes', () => {
		const after = macos.map((d) => ({ ...d, space: null }));
		expect(driveChanges(macos, after)).toEqual([]);
	});
});
