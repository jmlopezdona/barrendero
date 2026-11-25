import { describe, expect, it } from 'vitest';
import type { DriveKind, DriveMedia } from '#lib/ipc/index.ts';
import { driveName, driveSubtitle, kindLabel } from './labels.ts';

describe('driveName', () => {
	it('adds the letter on Windows', () => {
		expect(driveName({ label: 'Windows', mountPoint: 'C:\\' })).toBe('Windows (C:)');
	});

	it('uses «Disco local» when a Windows drive has no label', () => {
		expect(driveName({ label: null, mountPoint: 'D:\\' })).toBe('Disco local (D:)');
	});

	it('uses the volume name on macOS', () => {
		expect(driveName({ label: 'Macintosh HD', mountPoint: '/' })).toBe('Macintosh HD');
		expect(driveName({ label: null, mountPoint: '/Volumes/X' })).toBe('/Volumes/X');
	});
});

describe('subtitles (spec «Clasificar el tipo de unidad»)', () => {
	it.each([
		['internal', 'ssd', 'APFS', 'SSD interno · APFS'],
		['internal', 'hdd', 'NTFS', 'Disco duro · NTFS'],
		['external', 'ssd', 'exFAT', 'SSD externo · exFAT'],
		['removable', 'unknown', 'FAT32', 'Extraíble · FAT32'],
		['network', 'unknown', 'SMB', 'Unidad de red · SMB'],
		['internal', 'unknown', 'APFS', 'Unidad interna · APFS']
	] as [DriveKind, DriveMedia, string, string][])('%s %s %s → %s', (kind, media, fs, text) => {
		expect(driveSubtitle({ kind, media, fileSystem: fs })).toBe(text);
	});

	it('names every kind and medium', () => {
		expect(kindLabel('external', 'hdd')).toBe('Disco duro externo');
		expect(kindLabel('external', 'unknown')).toBe('Unidad externa');
		expect(kindLabel('removable', 'ssd')).toBe('Extraíble');
	});
});
