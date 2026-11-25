import { describe, expect, it } from 'vitest';
import { DRIVE_FIXTURES } from '#lib/ipc/mock.ts';
import type { Drive } from '#lib/ipc/index.ts';
import { en } from '#lib/i18n/messages/en.ts';
import { es } from '#lib/i18n/messages/es.ts';
import { driveChanges as changesIn } from './changes.ts';

const driveChanges = (before: Drive[], after: Drive[]) => changesIn(es, before, after);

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

describe('driveChanges in English', () => {
	it('announces with English quotes', () => {
		const after = macos.filter((d) => d.label !== 'Samsung T7');
		expect(changesIn(en, macos, after)[0].message).toBe('“Samsung T7” was disconnected');
		expect(changesIn(en, windows.slice(0, 2), windows)[0].message).toBe('“USB (E:)” was connected');
	});
});
