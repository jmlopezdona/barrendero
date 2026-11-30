import { describe, expect, it } from 'vitest';
import { palettes, tokens } from '#lib/design/tokens.ts';
import { MIN_FRACTION, MockTree, TREE_FIXTURES } from '#lib/ipc/mock-tree.ts';
import { blockName, drawIcicle, Measurer, type Ctx } from './draw.ts';
import { geosOf, toPx, type Rows } from './layout.ts';

const ROWS: Rows = { heights: [48, 76, 66, 58], gap: 3 };

/** A context that records the calls; every character is 7 px wide. */
function recorder() {
	const calls: { op: string; args: unknown[]; fill?: unknown; alpha?: number; font?: string }[] =
		[];
	const ctx = {
		fillStyle: '',
		strokeStyle: '',
		lineWidth: 1,
		globalAlpha: 1,
		font: '',
		textBaseline: 'alphabetic',
		measureText: (text: string) => ({ width: [...text].length * 7 }) as TextMetrics
	} as unknown as Ctx & Record<string, unknown>;
	for (const op of [
		'save',
		'restore',
		'beginPath',
		'roundRect',
		'rect',
		'clip',
		'fill',
		'stroke',
		'fillText',
		'clearRect',
		'moveTo',
		'lineTo',
		'translate',
		'scale',
		'setTransform'
	]) {
		(ctx as Record<string, unknown>)[op] = (...args: unknown[]) =>
			calls.push({ op, args, fill: ctx.fillStyle, alpha: ctx.globalAlpha, font: ctx.font });
	}
	return { ctx, calls };
}

const tree = new MockTree(TREE_FIXTURES.macos);
const view = tree.view(tree.root, 4, MIN_FRACTION);
const texts = {
	other: 'Otros ficheros',
	root: 'Macintosh HD',
	size: (b: number) => `${Math.round(b / 1e9)} GB`
};

describe('drawIcicle', () => {
	it('fills one rounded rectangle per visible block, in the colour of its kind', () => {
		const { ctx, calls } = recorder();
		const blocks = toPx(geosOf(view), 1000, ROWS, 64, 40);
		drawIcicle(
			ctx,
			blocks,
			1000,
			300,
			texts,
			{ palette: palettes.dark, canGoUp: false },
			new Measurer(ctx)
		);
		const fills = calls.filter((c) => c.op === 'fill');
		expect(fills).toHaveLength(blocks.filter((b) => b.pw > 0).length);
		expect(fills[0].fill).toBe(tokens.kind.sys);
		const usersIndex = view.nodes.findIndex((n) => n.name === 'Users');
		expect(fills[usersIndex].fill).toBe(tokens.kind.docs);
	});

	it('names the root as the drive and labels only wide blocks', () => {
		const { ctx, calls } = recorder();
		const blocks = toPx(geosOf(view), 1000, ROWS, 64, 40);
		drawIcicle(
			ctx,
			blocks,
			1000,
			300,
			texts,
			{ palette: palettes.dark, canGoUp: false },
			new Measurer(ctx)
		);
		const names = calls.filter((c) => c.op === 'fillText').map((c) => c.args[0]);
		expect(names[0]).toBe('Macintosh HD');
		expect(names).toContain('Users');
		const labelled = blocks.filter((b) => b.showLabel).length;
		expect(names.length).toBeLessThanOrEqual(labelled * 2);
	});

	it('rings the selected block and dims loose files', () => {
		const dl = tree.view(
			tree.view(tree.root, 3, MIN_FRACTION).nodes.find((n) => n.name === 'jomalopez')!.id!,
			2,
			MIN_FRACTION
		);
		const downloads = dl.nodes.find((n) => n.name === 'Downloads')!.id!;
		const v = tree.view(downloads, 2, MIN_FRACTION);
		const blocks = toPx(geosOf(v), 1000, ROWS, 64, 40);
		const { ctx, calls } = recorder();
		drawIcicle(
			ctx,
			blocks,
			1000,
			300,
			texts,
			{ palette: palettes.dark, canGoUp: true, selected: blocks[1].key },
			new Measurer(ctx)
		);
		const strokes = calls.filter((c) => c.op === 'stroke' && c.args.length === 0);
		expect(strokes.length).toBeGreaterThanOrEqual(2);
		const loose = blocks.findIndex((b) => b.node.other);
		const fills = calls.filter((c) => c.op === 'fill');
		expect(fills[loose].alpha).toBe(tokens.opacity.other);
		const names = calls.filter((c) => c.op === 'fillText').map((c) => c.args[0]);
		expect(names[0]).toBe('↑ Downloads');
	});

	it('cuts long names with an ellipsis to fit', () => {
		const { ctx } = recorder();
		const m = new Measurer(ctx);
		expect(m.fit('x', 'abcdefghij', 70)).toBe('abcdefghij');
		expect(m.fit('x', 'abcdefghij', 35)).toBe('abcd…');
		expect(m.fit('x', 'abcdefghij', 5)).toBe('');
	});

	it('measures the height of the capitals, by font, or takes Inter’s (fix-treemap-header-text)', () => {
		const { ctx } = recorder();
		let measured = 0;
		(ctx as Record<string, unknown>).measureText = (text: string) => {
			measured++;
			return {
				width: [...text].length * 7,
				actualBoundingBoxAscent: ctx.font.includes('20px') ? 14.5 : 8.6
			} as TextMetrics;
		};
		const m = new Measurer(ctx);
		expect(m.capHeight('600 12px Inter')).toBe(8.6);
		expect(m.capHeight('600 20px Inter')).toBe(14.5);
		expect(m.capHeight('600 12px Inter')).toBe(8.6);
		expect(measured).toBe(2);
		// The recording context without `actualBoundingBoxAscent`: 0.72 × the size.
		const plain = new Measurer(recorder().ctx);
		expect(plain.capHeight('600 12px Inter')).toBeCloseTo(8.64);
		expect(plain.capHeight('500 11px/1.2 "JetBrains Mono"')).toBeCloseTo(7.92);
	});

	it('names loose files in the active language', () => {
		const blocks = toPx(geosOf(view), 1000, ROWS, 64, 40);
		const other = { ...blocks[1], node: { ...blocks[1].node, other: true, name: '' } };
		expect(
			blockName(
				other,
				{ ...texts, other: 'Other files' },
				{ palette: palettes.dark, canGoUp: false }
			)
		).toBe('Other files');
	});

	it('stripes the marked blocks with accent, and only them (add-deletion-cart)', () => {
		const { ctx, calls } = recorder();
		const blocks = toPx(geosOf(view), 1000, ROWS, 64, 40);
		const users = blocks.find((b) => b.node.name === 'Users')!;
		drawIcicle(
			ctx,
			blocks,
			1000,
			300,
			texts,
			{ palette: palettes.dark, canGoUp: false, marked: new Set([users.key]) },
			new Measurer(ctx)
		);
		const strokes = calls.filter((c) => c.op === 'stroke');
		const striped = calls.filter((c) => c.op === 'lineTo');
		expect(striped.length).toBeGreaterThan(users.pw / (tokens.icicle.stripe * 3));
		// Every stripe ends inside the clip of the Users block.
		for (const c of striped) {
			const [x, y] = c.args as number[];
			expect(y).toBe(users.py);
			expect(x).toBeGreaterThanOrEqual(users.px - 1);
		}
		const { ctx: plainCtx, calls: plain } = recorder();
		drawIcicle(
			plainCtx,
			blocks,
			1000,
			300,
			texts,
			{ palette: palettes.dark, canGoUp: false },
			new Measurer(plainCtx)
		);
		expect(plain.some((c) => c.op === 'lineTo')).toBe(false);
		expect(strokes.length).toBeGreaterThan(plain.filter((c) => c.op === 'stroke').length);
	});
});

describe('drawIcicle on physical pixels (fix-crisp-map-edges)', () => {
	const whole = (v: number, dpr: number) => Math.abs(v * dpr - Math.round(v * dpr)) < 1e-6;

	for (const dpr of [2, 1.5]) {
		it(`puts the blocks on physical pixels with even gaps at ${dpr}×`, () => {
			const { ctx, calls } = recorder();
			const width = 989.64;
			const blocks = toPx(geosOf(view), width, ROWS, 64, 40);
			expect(blocks.some((b) => b.pw > 0 && !whole(b.px, dpr))).toBe(true);
			drawIcicle(
				ctx,
				blocks,
				width,
				300,
				texts,
				{ palette: palettes.dark, canGoUp: false, dpr },
				new Measurer(ctx)
			);
			const fills = calls.filter((c, i) => c.op === 'roundRect' && calls[i + 1]?.op === 'fill');
			expect(fills).toHaveLength(blocks.filter((b) => b.pw > 0).length);
			for (const c of fills) {
				const [x, y, w, h] = c.args as number[];
				expect([x, y, x + w, y + h].every((v) => whole(v, dpr))).toBe(true);
			}
			// Second row: the gaps between neighbours are the layout's, give or take a physical pixel.
			const row = fills
				.map((c) => c.args as number[])
				.filter(([, y]) => Math.abs(y - (fills[1].args[1] as number)) < 1e-6)
				.sort((a, b) => a[0] - b[0]);
			for (let i = 1; i < row.length; i++) {
				const gap = row[i][0] - (row[i - 1][0] + row[i - 1][2]);
				expect(Math.abs(gap - ROWS.gap)).toBeLessThanOrEqual(1 / dpr + 1e-9);
			}
		});
	}
});
