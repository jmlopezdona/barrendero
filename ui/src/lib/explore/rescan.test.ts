import { describe, expect, it } from 'vitest';
import { en } from '#lib/i18n/messages/en.ts';
import { es } from '#lib/i18n/messages/es.ts';
import { MIN_FRACTION, MockTree, TREE_FIXTURES } from '#lib/ipc/mock-tree.ts';
import type { NodeId, RescanReport, View } from '#lib/ipc/types.ts';
import { EMPTY_CART, chainOfBlock, toggle, type Cart } from './cart.ts';
import {
	driftNotice,
	focusAfterRescan,
	prunedCart,
	rescanErrorNotice,
	rescanNotice,
	rescanRejectionOf,
	selectionAfterRescan
} from './rescan.ts';

const NBSP = '\u00a0';
const mac = new MockTree(TREE_FIXTURES.macos);
const viewOf = (focus: NodeId) => mac.view(focus, 4, MIN_FRACTION);
const idIn = (view: View, name: string) => view.nodes.find((n) => n.name === name)!.id!;

function walk(...names: string[]): View {
	let view = viewOf(mac.root);
	for (const name of names) view = viewOf(idIn(view, name));
	return view;
}

const report = (before: number, after: number, gone = false): RescanReport => ({
	generation: 3,
	beforeBytes: before,
	afterBytes: after,
	gone
});

describe('rescanNotice', () => {
	it('tells the size before and now, in each language', () => {
		const ok = rescanNotice(report(1.8e9, 0), 'node_modules', es.explore.folderRescan, 'es');
		expect(ok).toEqual({
			variant: 'success',
			title: 'Carpeta actualizada: «node_modules»',
			detail: `Antes 1,8${NBSP}GB · ahora 0${NBSP}B`
		});
		const en1 = rescanNotice(report(1.8e9, 0), 'node_modules', en.explore.folderRescan, 'en');
		expect(en1.title).toBe('Folder updated: “node_modules”');
		expect(en1.detail).toBe(`Before 1.8${NBSP}GB · now 0${NBSP}B`);
	});

	it('tells that a folder was no longer there', () => {
		expect(rescanNotice(report(5e9, 0, true), 'viejo', es.explore.folderRescan, 'es')).toEqual({
			variant: 'info',
			title: 'Ya no estaba: «viejo»',
			detail: 'Se ha quitado del análisis.'
		});
	});
});

describe('rescan errors', () => {
	const t = es.explore.folderRescan;
	it('turns rejections into codes', () => {
		expect(rescanRejectionOf({ code: 'busy' })).toEqual({ code: 'busy' });
		expect(rescanRejectionOf({ code: 'failed', detail: 'E/S' })).toEqual({
			code: 'failed',
			detail: 'E/S'
		});
		expect(rescanRejectionOf(new Error('boom')).code).toBe('failed');
	});

	it('says nothing when cancelled, and why otherwise', () => {
		expect(rescanErrorNotice({ code: 'cancelled' }, 'x', t)).toBeUndefined();
		expect(rescanErrorNotice({ code: 'busy' }, 'x', t)).toMatchObject({
			variant: 'error',
			title: 'No se puede volver a analizar ahora'
		});
		expect(rescanErrorNotice({ code: 'notAFolder' }, 'datos', t)?.detail).toContain('«datos»');
		expect(rescanErrorNotice({ code: 'failed', detail: 'E/S' }, 'x', t)?.detail).toBe('E/S');
	});
});

describe('prunedCart', () => {
	const lib = walk('Users', 'jomalopez', 'Library');
	const markBlock = (cart: Cart, view: View, name: string) => {
		const index = view.nodes.findIndex((n) => n.name === name);
		const node = view.nodes[index];
		return toggle(cart, {
			id: node.id!,
			name: node.name,
			bytes: node.bytes,
			kind: node.kind,
			isFile: node.isFile,
			protected: false,
			chain: chainOfBlock(view, index)
		});
	};
	const developer = idIn(lib, 'Developer');

	it('takes out the marks inside the folder and keeps its own', () => {
		let cart = markBlock(EMPTY_CART, lib, 'DerivedData');
		cart = markBlock(cart, lib, 'Caches');
		const { cart: next, removed } = prunedCart(cart, developer, false);
		expect(removed.map((m) => m.name)).toEqual(['DerivedData']);
		expect(next.marks.map((m) => m.name)).toEqual(['Caches']);
		const own = markBlock(EMPTY_CART, lib, 'Developer');
		expect(prunedCart(own, developer, false).cart).toBe(own);
	});

	it('takes out the mark of a folder that is gone', () => {
		const own = markBlock(EMPTY_CART, lib, 'Developer');
		expect(prunedCart(own, developer, true).cart.marks).toEqual([]);
	});
});

describe('focus and selection after a rescan', () => {
	const developer = walk('Users', 'jomalopez', 'Library', 'Developer');
	const lib = walk('Users', 'jomalopez', 'Library');
	const libId = lib.focus;
	const devId = developer.focus;

	it('a focus inside the folder goes up to it', () => {
		expect(focusAfterRescan(developer, libId, false)).toBe(libId);
		expect(focusAfterRescan(developer, devId, false)).toBe(devId);
		// Gone: its parent.
		expect(focusAfterRescan(developer, devId, true)).toBe(libId);
		// A folder elsewhere: the focus stays.
		const downloads = idIn(walk('Users', 'jomalopez'), 'Downloads');
		expect(focusAfterRescan(developer, downloads, false)).toBe(devId);
	});

	it('a selection inside the folder goes to it', () => {
		const derived = idIn(lib, 'DerivedData');
		expect(selectionAfterRescan(lib, { node: derived }, devId, false)).toEqual({ node: devId });
		// The folder itself stays selected; one elsewhere keeps the usual rule.
		expect(selectionAfterRescan(lib, { node: devId }, devId, false)).toBeUndefined();
		const caches = idIn(lib, 'Caches');
		expect(selectionAfterRescan(lib, { node: caches }, devId, false)).toBeUndefined();
		// «Otros ficheros» of the folder were replaced too.
		expect(selectionAfterRescan(lib, { otherOf: devId }, devId, false)).toEqual({ node: devId });
	});

	it('a selection of a folder that is gone, or inside it, goes to its parent', () => {
		const derived = idIn(lib, 'DerivedData');
		expect(selectionAfterRescan(lib, { node: devId }, devId, true)).toEqual({ node: libId });
		expect(selectionAfterRescan(lib, { node: derived }, devId, true)).toEqual({ node: libId });
	});
});

describe('driftNotice', () => {
	it('tells how much the space in use moved, only when stale', () => {
		const t = es.explore.drift;
		expect(driftNotice({ state: 'stale', deltaBytes: 12.4e9 }, t, 'es')).toEqual({
			title: 'El disco ha cambiado desde el análisis',
			text: `Hay 12,4${NBSP}GB más en uso que cuando se analizó. Reanaliza la unidad para verlo al día.`
		});
		expect(driftNotice({ state: 'stale', deltaBytes: -8e9 }, t, 'es')?.text).toContain(
			`8,0${NBSP}GB menos en uso`
		);
		expect(
			driftNotice({ state: 'stale', deltaBytes: 12.4e9 }, en.explore.drift, 'en')?.text
		).toContain(`12.4${NBSP}GB more in use`);
		expect(driftNotice({ state: 'current', deltaBytes: 3e9 }, t, 'es')).toBeUndefined();
		expect(driftNotice({ state: 'unknown', deltaBytes: 0 }, t, 'es')).toBeUndefined();
		expect(driftNotice(undefined, t, 'es')).toBeUndefined();
	});
});
