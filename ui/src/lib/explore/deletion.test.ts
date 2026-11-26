import { describe, expect, it } from 'vitest';
import { en } from '#lib/i18n/messages/en.ts';
import { es } from '#lib/i18n/messages/es.ts';
import { MIN_FRACTION, MockTree, TREE_FIXTURES } from '#lib/ipc/mock-tree.ts';
import type { DeletedItem, DeleteReport, NodeId, View } from '#lib/ipc/types.ts';
import { EMPTY_CART, toggle, type Cart } from './cart.ts';
import {
	afterReport,
	jumpTarget,
	keptSelection,
	noTrashOffer,
	rejectionOf,
	rejectionText,
	remainingCart,
	resultRows,
	resultSummary,
	type ConfirmItem
} from './deletion.ts';

const NBSP = ' ';
const GB = 1e9;
const mac = new MockTree(TREE_FIXTURES.macos);
const viewOf = (focus: NodeId) => mac.view(focus, 4, MIN_FRACTION);
const idIn = (view: View, name: string) => view.nodes.find((n) => n.name === name)!.id!;

/** The view with the focus on `names`, one after the other from the root. */
function walk(...names: string[]): View {
	let view = viewOf(mac.root);
	for (const name of names) view = viewOf(idIn(view, name));
	return view;
}

const item = (node: NodeId, name: string, outcome: DeletedItem['outcome']): DeletedItem => ({
	node,
	name,
	path: `/x/${name}`,
	outcome
});

const report = (mode: DeleteReport['mode'], items: DeletedItem[], freed = 0): DeleteReport => ({
	mode,
	generation: 1,
	freedBytes: freed,
	trashedBytes: mode === 'trash' ? freed : 0,
	items
});

const confirm = (id: NodeId, name: string, bytes: number): ConfirmItem => ({
	id,
	name,
	path: `/x/${name}`,
	bytes
});

function cartOf(...ids: NodeId[]): Cart {
	return ids.reduce(
		(cart, id) =>
			toggle(cart, {
				id,
				name: `n${id}`,
				bytes: GB,
				kind: 'cache',
				isFile: false,
				protected: false,
				chain: [0]
			}),
		EMPTY_CART
	);
}

describe('after a report', () => {
	it('closes when everything was deleted or already gone', () => {
		const r = report('trash', [
			item(1, 'a', { status: 'deleted', bytes: GB }),
			item(2, 'b', { status: 'gone', bytes: GB })
		]);
		expect(afterReport(r)).toBe('done');
	});

	it('shows the result with a partial or a failed item', () => {
		const partial = item(1, 'a', {
			status: 'partial',
			freedBytes: GB,
			remainingBytes: GB,
			errorCount: 1,
			errors: []
		});
		const failed = item(2, 'b', { status: 'failed', reason: { code: 'inUse' } });
		expect(afterReport(report('permanent', [partial]))).toBe('result');
		expect(afterReport(report('permanent', [failed]))).toBe('result');
	});

	it('offers deleting for good only what had no Trash, and only in Trash mode', () => {
		const items = [
			item(1, 'a', { status: 'failed', reason: { code: 'noTrash' } }),
			item(2, 'b', { status: 'failed', reason: { code: 'inUse' } }),
			item(3, 'c', { status: 'deleted', bytes: GB })
		];
		const asked = [confirm(1, 'a', GB), confirm(2, 'b', GB), confirm(3, 'c', GB)];
		expect(noTrashOffer(report('trash', items), asked).map((i) => i.id)).toEqual([1]);
		expect(noTrashOffer(report('permanent', items), asked)).toEqual([]);
	});

	it('keeps marked only what failed whole', () => {
		const r = report('permanent', [
			item(1, 'a', { status: 'deleted', bytes: GB }),
			item(2, 'b', { status: 'gone', bytes: GB }),
			item(3, 'c', {
				status: 'partial',
				freedBytes: GB,
				remainingBytes: GB,
				errorCount: 1,
				errors: []
			}),
			item(4, 'd', { status: 'failed', reason: { code: 'permissionDenied' } })
		]);
		expect(remainingCart(cartOf(1, 2, 3, 4), r).marks.map((m) => m.id)).toEqual([4]);
		expect(
			remainingCart(cartOf(1), report('trash', [item(1, 'a', { status: 'deleted', bytes: GB })]))
				.marks
		).toEqual([]);
	});
});

describe('where the focus goes', () => {
	const deep = walk('Users', 'jomalopez', 'Library', 'Developer', 'DerivedData');
	const ids = deep.ancestors.map((a) => a.id);
	const [library, developer, derived] = ids.slice(-3);
	const gone = (id: NodeId) => item(id, 'x', { status: 'deleted', bytes: GB });

	it('goes to the parent of the highest ancestor taken out', () => {
		expect(jumpTarget(deep, report('trash', [gone(developer)]))).toBe(library);
		expect(jumpTarget(deep, report('trash', [gone(derived)]))).toBe(developer);
		expect(jumpTarget(deep, report('trash', [gone(derived), gone(developer)]))).toBe(library);
	});

	it('stays when the focus is untouched', () => {
		const other = idIn(walk('Users', 'jomalopez', 'Library'), 'Caches');
		expect(jumpTarget(deep, report('trash', [gone(other)]))).toBe(derived);
	});

	it('goes to a partly deleted ancestor, and stays on a partly deleted focus', () => {
		const partial = (id: NodeId) =>
			item(id, 'x', {
				status: 'partial',
				freedBytes: GB,
				remainingBytes: GB,
				errorCount: 1,
				errors: []
			});
		expect(jumpTarget(deep, report('permanent', [partial(developer)]))).toBe(developer);
		expect(jumpTarget(deep, report('permanent', [partial(derived)]))).toBe(derived);
	});

	it('keeps the selection while it is still there and the focus did not move', () => {
		const lib = walk('Users', 'jomalopez', 'Library');
		const caches = idIn(lib, 'Caches');
		const children = mac.children(lib.focus, 200);
		expect(keptSelection({ node: caches }, lib.focus, lib, children)).toEqual({ node: caches });
		expect(keptSelection({ node: 99_999 }, lib.focus, lib, children)).toEqual({ node: lib.focus });
		expect(keptSelection({ node: caches }, mac.root, lib, children)).toEqual({ node: lib.focus });
		expect(keptSelection({ otherOf: lib.focus }, lib.focus, lib, children)).toEqual({
			otherOf: lib.focus
		});
	});
});

describe('result texts', () => {
	const asked = [confirm(1, 'Una sola carpeta', 10 * GB), confirm(2, 'Sin permiso', 1.5 * GB)];
	const partialReport = report(
		'permanent',
		[
			item(1, 'Una sola carpeta', {
				status: 'partial',
				freedBytes: 8 * GB,
				remainingBytes: 2 * GB,
				errorCount: 140,
				errors: [{ path: '/x/bloqueado', reason: { code: 'inUse' } }]
			}),
			item(2, 'Sin permiso', { status: 'failed', reason: { code: 'permissionDenied' } }),
			item(3, 'Boda', { status: 'deleted', bytes: 7.9 * GB })
		],
		15.9 * GB
	);

	it('says what was freed and what had problems, in Spanish', () => {
		expect(resultSummary(partialReport, es.explore.deletion, 'Papelera', 'es')).toBe(
			`Se han liberado 15,9${NBSP}GB. 1 elemento se borró en parte y 1 elemento no se borró.`
		);
		const rows = resultRows(partialReport, asked, es.explore.deletion, 'Papelera', 'es');
		expect(rows.map((r) => r.status)).toEqual(['partial', 'failed', 'deleted']);
		expect(rows[0].detail).toBe(`Se borró en parte: liberados 8,0${NBSP}GB, quedan 2,0${NBSP}GB.`);
		expect(rows[0].errors).toEqual([{ path: '/x/bloqueado', reason: 'En uso por otra app' }]);
		expect(rows[0].more).toBe('y 139 más');
		expect(rows[1].detail).toBe('No se borró. Sin permiso. Sigue en «Para borrar».');
		expect(rows[1].size).toBe(`1,5${NBSP}GB`);
		expect(rows[2].detail).toBe('Se eliminó definitivamente.');
	});

	it('says the same in English, with the Trash of the system', () => {
		const noTrash = report(
			'trash',
			[
				item(1, 'Big', { status: 'failed', reason: { code: 'noTrash' } }),
				item(2, 'Boda', { status: 'deleted', bytes: 7.9 * GB })
			],
			7.9 * GB
		);
		expect(resultSummary(noTrash, en.explore.deletion, 'Recycle Bin', 'en')).toBe(
			`7.9${NBSP}GB moved to Recycle Bin. 1 item wasn’t moved.`
		);
		const rows = resultRows(noTrash, asked, en.explore.deletion, 'Recycle Bin', 'en');
		expect(rows[0].detail).toBe(
			'Not moved. This drive has no Recycle Bin, or it doesn’t fit. Still in “To delete”.'
		);
		expect(rows[1].detail).toBe('Moved to Recycle Bin.');
	});

	it('keeps the system message of an unexpected failure apart', () => {
		const r = report('permanent', [
			item(1, 'a', { status: 'failed', reason: { code: 'failed', detail: 'os error 5' } })
		]);
		const [row] = resultRows(r, [], es.explore.deletion, 'Papelera', 'es');
		expect(row.detail).toBe('No se borró. Error del sistema. Sigue en «Para borrar».');
		expect(row.systemDetail).toBe('os error 5');
	});
});

describe('rejections', () => {
	it('names the node the backend refused, protected paths included', () => {
		const items = [confirm(7, 'Caches', GB)];
		const error = rejectionOf({ code: 'protected', node: 7, protection: { code: 'itself' } });
		expect(rejectionText(error, items, es.explore.deletion)).toBe(
			'«Caches» está protegida: Barrendero no la borra. No se ha tocado ningún elemento; tus marcas siguen como estaban.'
		);
		expect(
			rejectionText(rejectionOf({ code: 'alreadyDeleting' }), items, en.explore.deletion)
		).toBe('Another deletion is running. Wait for it to finish and try again.');
	});

	it('turns anything unexpected into a failure', () => {
		expect(rejectionOf(new Error('boom'))).toEqual({ code: 'failed', detail: 'boom' });
		expect(rejectionOf({ code: 'nope' })).toEqual({ code: 'failed', detail: '[object Object]' });
	});
});
