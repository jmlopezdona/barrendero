import { describe, expect, it } from 'vitest';
import { en } from '#lib/i18n/messages/en.ts';
import { es } from '#lib/i18n/messages/es.ts';
import type { EmptyTrashReport, TrashInfo } from '#lib/ipc/types.ts';
import {
	afterEmpty,
	canEmpty,
	emptyPartialNotice,
	emptyRejectionNotice,
	emptyRejectionOf,
	emptyRows,
	trashShown
} from './trash.ts';

const available = (totalBytes: number, movedBytes: number): TrashInfo => ({
	driveId: '/',
	state: { status: 'available', totalBytes, items: 3 },
	movedBytes
});
const noAccess = (movedBytes: number): TrashInfo => ({
	driveId: '/',
	state: { status: 'noAccess' },
	movedBytes
});
const noTrash: TrashInfo = { driveId: 'Q:\\', state: { status: 'noTrash' }, movedBytes: 0 };

const report = (over: Partial<EmptyTrashReport> = {}): EmptyTrashReport => ({
	freedBytes: 114.9e9,
	remainingBytes: 0,
	errorCount: 0,
	errors: [],
	trashedBytes: 0,
	generation: null,
	...over
});

describe('the Trash of the drive (add-empty-trash, D6)', () => {
	it('shows the whole Trash when it is known, and what Barrendero moved when it is not', () => {
		expect(trashShown(available(114.9e9, 108.1e9), 108.1e9)).toBe(114.9e9);
		expect(trashShown(noAccess(108.1e9), 108.1e9)).toBe(108.1e9);
		expect(trashShown(noTrash, 0)).toBe(0);
		// Not read yet: what the summary says Barrendero moved.
		expect(trashShown(undefined, 6e9)).toBe(6e9);
	});

	it('offers to empty it when there is something in it or it cannot be read', () => {
		expect(canEmpty(available(6.8e9, 0))).toBe(true);
		expect(canEmpty(available(0, 0))).toBe(false);
		expect(canEmpty(noAccess(0))).toBe(true);
		expect(canEmpty(noTrash)).toBe(false);
		expect(canEmpty(undefined)).toBe(false);
	});

	it('lists what was moved, what was already there and what will be freed', () => {
		expect(emptyRows(available(114.9e9, 108.1e9))).toEqual({
			access: true,
			moved: 108.1e9,
			already: 114.9e9 - 108.1e9,
			total: 114.9e9
		});
		// What was moved is never more than the total.
		expect(emptyRows(available(5e9, 8e9))).toEqual({
			access: true,
			moved: 5e9,
			already: 0,
			total: 5e9
		});
		expect(emptyRows(noAccess(108.1e9))).toEqual({ access: false, moved: 108.1e9 });
	});

	it('tells a full emptying from one with something left', () => {
		expect(afterEmpty(report())).toBe('done');
		expect(afterEmpty(report({ remainingBytes: 2e9, errorCount: 1 }))).toBe('partial');
		expect(afterEmpty(report({ errorCount: 1 }))).toBe('partial');
	});

	it('says what was freed, what is left and why, in both languages', () => {
		const partial = report({
			freedBytes: 112.9e9,
			remainingBytes: 2e9,
			errorCount: 1,
			errors: [{ path: '/Users/ana/.Trash/Grabación.mov', reason: { code: 'inUse' } }]
		});
		expect(emptyPartialNotice(partial, es.explore.deletion, 'Papelera', 'es')).toEqual({
			title: 'Papelera vaciada en parte: 113\u00a0GB liberados',
			detail: 'Quedan 2,0\u00a0GB en la Papelera. Grabación.mov: En uso por otra app.'
		});
		expect(emptyPartialNotice(partial, en.explore.deletion, 'Trash', 'en')).toEqual({
			title: 'Trash partly emptied: 113\u00a0GB freed',
			detail: '2.0\u00a0GB is still in the Trash. Grabación.mov: In use by another app.'
		});
		const many = report({
			remainingBytes: 3e9,
			errorCount: 23,
			errors: [{ path: 'C:\\', reason: { code: 'failed', detail: 'HRESULT 0x80004005' } }]
		});
		expect(
			emptyPartialNotice(many, es.explore.deletion, 'Papelera de reciclaje', 'es').detail
		).toBe('Quedan 3,0\u00a0GB en la Papelera de reciclaje. C:: Error del sistema. Y 22 más.');
	});

	it('translates a refusal of the backend', () => {
		expect(emptyRejectionOf({ code: 'alreadyDeleting' })).toEqual({ code: 'alreadyDeleting' });
		expect(emptyRejectionOf(new Error('boom'))).toEqual({ code: 'failed', detail: 'Error: boom' });
		expect(
			emptyRejectionNotice({ code: 'alreadyDeleting' }, es.explore.deletion, 'Papelera')
		).toEqual({
			title: 'No se ha vaciado la Papelera',
			detail: 'Ya hay un borrado en curso. Espera a que termine y vuelve a intentarlo.'
		});
		expect(emptyRejectionNotice({ code: 'noTrash' }, en.explore.deletion, 'Recycle Bin')).toEqual({
			title: 'The Recycle Bin wasn’t emptied',
			detail: 'This drive has no Recycle Bin. Nothing was touched.'
		});
	});

	it('has the titles of the confirmation in both languages', () => {
		expect(es.explore.deletion.emptyTitle('Papelera', 'Macintosh HD')).toBe(
			'¿Vaciar la Papelera de Macintosh HD?'
		);
		expect(es.explore.deletion.emptyTitle('Papelera de reciclaje', 'Windows (C:)')).toBe(
			'¿Vaciar la Papelera de reciclaje de Windows (C:)?'
		);
		expect(en.explore.deletion.emptyTitle('Trash', 'Macintosh HD')).toBe(
			'Empty the Trash on Macintosh HD?'
		);
		expect(en.explore.deletion.emptyConfirm('Trash')).toBe('Empty Trash');
		expect(es.explore.deletion.emptied('Papelera', '115 GB')).toBe(
			'Papelera vaciada: 115 GB liberados'
		);
	});
});
