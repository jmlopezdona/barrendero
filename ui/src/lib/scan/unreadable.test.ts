import { describe, expect, it } from 'vitest';
import { en } from '#lib/i18n/messages/en.ts';
import { es } from '#lib/i18n/messages/es.ts';
import type { PermissionStatus, UnreadableFolder } from '#lib/ipc/types.ts';
import { actionFor, unreadableListGroups, unreadableNotices } from './unreadable.ts';

const MISSING: PermissionStatus = { os: 'macos', fullDiskAccess: 'missing' };
const GRANTED: PermissionStatus = { os: 'macos', fullDiskAccess: 'granted' };
const UNKNOWN: PermissionStatus = { os: 'macos', fullDiskAccess: 'unknown' };
const USER: PermissionStatus = { os: 'windows', elevated: false };
const ADMIN: PermissionStatus = { os: 'windows', elevated: true };

const folder = (path: string, reason: UnreadableFolder['reason']): UnreadableFolder => ({
	path,
	reason
});

describe('notices of the unreadable folders (add-permissions-onboarding)', () => {
	it('macOS without Full Disk Access: protected by macOS with System Settings, and the rest', () => {
		const notices = unreadableNotices(
			es,
			'es',
			false,
			{ restricted: 193, denied: 4, other: 0 },
			MISSING
		);
		expect(notices).toEqual([
			{
				group: 'restricted',
				title: '193 carpetas protegidas por macOS',
				text: 'Su tamaño no se cuenta. Muchas se pueden leer si concedes «Acceso total al disco» a Barrendero.',
				action: 'openSettings'
			},
			{
				group: 'rest',
				title: '4 carpetas sin permiso de lectura',
				text: 'Su tamaño no se cuenta. Suelen ser carpetas de otros usuarios o del sistema.',
				action: null
			}
		]);
	});

	it('macOS with the permission (or nothing to tell): SIP, without an action', () => {
		for (const status of [GRANTED, UNKNOWN, null]) {
			const [restricted] = unreadableNotices(
				en,
				'en',
				false,
				{ restricted: 1, denied: 0, other: 0 },
				status
			);
			expect(restricted.title).toBe('1 folder protected by macOS');
			expect(restricted.text).toContain('SIP');
			expect(restricted.action).toBeNull();
		}
	});

	it('denied and other errors share one notice; none without folders', () => {
		const notices = unreadableNotices(
			es,
			'es',
			false,
			{ restricted: 0, denied: 30, other: 7 },
			GRANTED
		);
		expect(notices.map((n) => n.title)).toEqual(['37 carpetas sin permiso de lectura']);
		expect(
			unreadableNotices(es, 'es', false, { restricted: 0, denied: 0, other: 0 }, MISSING)
		).toEqual([]);
	});

	it('Windows: «Run as administrator» only without elevation', () => {
		const counts = { restricted: 0, denied: 12, other: 0 };
		const [user] = unreadableNotices(en, 'en', true, counts, USER);
		expect(user.title).toBe('12 folders without read permission');
		expect(user.text).toBe(en.scan.unreadableText.windows);
		expect(user.action).toBe('runAsAdmin');
		expect(unreadableNotices(en, 'en', true, counts, ADMIN)[0].action).toBeNull();
		expect(unreadableNotices(es, 'es', true, counts, null)[0].action).toBeNull();
	});

	it('each action belongs to its system and group', () => {
		expect(actionFor('restricted', MISSING)).toBe('openSettings');
		expect(actionFor('rest', MISSING)).toBeNull();
		expect(actionFor('rest', USER)).toBe('runAsAdmin');
		expect(actionFor('restricted', USER)).toBeNull();
	});
});

describe('list of the unreadable folders', () => {
	const folders = [
		folder('/Users/ana/Library/Mail', 'restricted'),
		folder('/Users/bea', 'denied'),
		folder('/Users/ana/Library/Safari', 'restricted'),
		folder('/broken', 'other')
	];
	const home = (path: string) => path.replace('/Users/ana', '~');

	it('groups them by reason, the notice it was opened from first, with what is left', () => {
		const counts = { restricted: 193, denied: 3, other: 1 };
		const groups = unreadableListGroups(es, 'es', false, folders, counts, 'restricted', home);
		expect(groups).toEqual([
			{
				group: 'restricted',
				title: '193 carpetas protegidas por macOS',
				items: [
					{ path: '/Users/ana/Library/Mail', label: '~/Library/Mail' },
					{ path: '/Users/ana/Library/Safari', label: '~/Library/Safari' }
				],
				more: 'Y 191 más.'
			},
			{
				group: 'rest',
				title: '4 carpetas sin permiso de lectura',
				items: [
					{ path: '/Users/bea', label: '/Users/bea' },
					{ path: '/broken', label: '/broken' }
				],
				more: 'Y 2 más.'
			}
		]);
		expect(
			unreadableListGroups(en, 'en', false, folders, counts, 'rest', home).map((g) => g.group)
		).toEqual(['rest', 'restricted']);
	});

	it('one group when there is only one reason; Windows has only one', () => {
		const denied = [folder('C:\\System Volume Information', 'denied')];
		const groups = unreadableListGroups(
			en,
			'en',
			true,
			denied,
			{ restricted: 0, denied: 1, other: 0 },
			'rest'
		);
		expect(groups).toEqual([
			{
				group: 'rest',
				title: '1 folder without read permission',
				items: [{ path: 'C:\\System Volume Information', label: 'C:\\System Volume Information' }],
				more: null
			}
		]);
	});
});
