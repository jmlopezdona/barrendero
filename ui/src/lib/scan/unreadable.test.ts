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

describe('the same notices in the Explorer (add-explorer-scan-notices, D3)', () => {
	const counts = { restricted: 193, denied: 21, other: 0 };

	it('scan context: the same texts as before', () => {
		expect(unreadableNotices(es, 'es', false, counts, MISSING, 'scan')).toEqual(
			unreadableNotices(es, 'es', false, counts, MISSING)
		);
	});

	it('macOS without the permission: System Settings, and scan again', () => {
		const [restricted, rest] = unreadableNotices(es, 'es', false, counts, MISSING, 'explorer');
		expect(restricted).toEqual({
			group: 'restricted',
			title: '193 carpetas protegidas por macOS',
			text: es.explore.notices.restrictedText.missing,
			action: 'openSettings'
		});
		expect(restricted.text).toContain('vuelves a analizar');
		expect(rest.text).toBe(es.scan.unreadableText.macos);
		expect(rest.action).toBeNull();
	});

	it('macOS with the permission now: suggests rescanning, without an action', () => {
		const [restricted] = unreadableNotices(en, 'en', false, counts, GRANTED, 'explorer');
		expect(restricted.text).toBe(en.explore.notices.restrictedText.granted);
		expect(restricted.text).toContain('rescan');
		expect(restricted.action).toBeNull();
	});

	it('macOS without an answer: the text of Analizando', () => {
		for (const status of [UNKNOWN, null]) {
			const [restricted] = unreadableNotices(es, 'es', false, counts, status, 'explorer');
			expect(restricted.text).toBe(es.scan.restrictedText.granted);
			expect(restricted.action).toBeNull();
		}
	});

	it('Windows not elevated offers administrator; elevated suggests rescanning', () => {
		const windowsCounts = { restricted: 0, denied: 12, other: 0 };
		const [user] = unreadableNotices(es, 'es', true, windowsCounts, USER, 'explorer');
		expect(user).toEqual({
			group: 'rest',
			title: '12 carpetas sin permiso de lectura',
			text: es.explore.notices.windowsText.notElevated,
			action: 'runAsAdmin'
		});
		const [admin] = unreadableNotices(es, 'es', true, windowsCounts, ADMIN, 'explorer');
		expect(admin.text).toBe(es.explore.notices.windowsText.elevated);
		expect(admin.action).toBeNull();
		const [none] = unreadableNotices(es, 'es', true, windowsCounts, null, 'explorer');
		expect(none.text).toBe(es.scan.unreadableText.windows);
	});

	it('«Y N más.» counts what the list leaves out, from the summary', () => {
		const listed = [
			folder('/Users/ana/Library/Mail', 'restricted'),
			folder('/Users/invitado', 'denied')
		];
		const groups = unreadableListGroups(es, 'es', false, listed, counts, 'restricted');
		expect(groups.map((g) => [g.title, g.items.length, g.more])).toEqual([
			['193 carpetas protegidas por macOS', 1, 'Y 192 más.'],
			['21 carpetas sin permiso de lectura', 1, 'Y 20 más.']
		]);
	});
});
