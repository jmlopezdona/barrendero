import { describe, expect, it } from 'vitest';
import { palettes, tokens } from '#lib/design/tokens.ts';
import { MIN_FRACTION, MockTree, TREE_FIXTURES } from '#lib/ipc/mock-tree.ts';
import type { View } from '#lib/ipc/types.ts';
import { Measurer, type Ctx } from '../icicle/draw.ts';
import { drawTreemap, rectName } from './draw.ts';
import { insideOf, layoutTreemap, METRICS } from './layout.ts';

/** A context that records the calls; every character is 7 px wide. */
function recorder() {
	const calls: { op: string; args: unknown[]; fill?: unknown; stroke?: unknown; alpha?: number }[] =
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
			calls.push({
				op,
				args,
				fill: ctx.fillStyle,
				stroke: ctx.strokeStyle,
				alpha: ctx.globalAlpha
			});
	}
	return { ctx, calls };
}

const mac = new MockTree(TREE_FIXTURES.macos);
const root: View = mac.view(mac.root, 4, MIN_FRACTION);
const texts = {
	other: 'Otros ficheros',
	root: 'Macintosh HD',
	size: (b: number) => `${Math.round(b / 1e9)} GB`
};
const downloadsView = (): View => {
	const home = mac.view(root.nodes.find((n) => n.name === 'jomalopez')!.id!, 2, MIN_FRACTION);
	return mac.view(home.nodes.find((n) => n.name === 'Downloads')!.id!, 2, MIN_FRACTION);
};
const W = 990;
const H = 580;
const draw = (view: View, state: Parameters<typeof drawTreemap>[5], w = W, h = H) => {
	const { ctx, calls } = recorder();
	const rects = layoutTreemap(view, w, h, METRICS);
	drawTreemap(ctx, rects, w, h, texts, state, METRICS, new Measurer(ctx));
	return { rects, calls };
};
const texts_ = (calls: ReturnType<typeof recorder>['calls']) =>
	calls.filter((c) => c.op === 'fillText').map((c) => c.args[0] as string);

describe('drawTreemap', () => {
	it('fills each drawn rectangle with the colour of its kind', () => {
		const { rects, calls } = draw(root, { palette: palettes.dark, canGoUp: false });
		const kindFills = calls.filter(
			(c) =>
				c.op === 'fill' &&
				c.fill !== palettes.dark.overlay.scrim &&
				c.fill !== palettes.dark.overlay.depth
		);
		expect(kindFills).toHaveLength(rects.filter((r) => r.drawn).length);
		expect(kindFills[0].fill).toBe(tokens.kind.sys);
		const users = rects.find((r) => r.node.name === 'Users')!;
		expect(kindFills[rects.filter((r) => r.drawn).indexOf(users)].fill).toBe(tokens.kind.docs);
	});

	it('darkens the inside of every nested folder, the focus included', () => {
		const { rects, calls } = draw(root, { palette: palettes.dark, canGoUp: false });
		const scrims = calls.filter((c) => c.op === 'fill' && c.fill === palettes.dark.overlay.scrim);
		expect(scrims).toHaveLength(rects.filter((r) => r.drawn && r.nested).length);
		const inside = insideOf(rects[0], METRICS);
		const rect = calls[calls.indexOf(scrims[0]) - 1];
		expect(rect).toMatchObject({ op: 'rect', args: [inside.x, inside.y, inside.w, inside.h] });
	});

	it('names the root as the drive and another focus with «↑ »', () => {
		expect(texts_(draw(root, { palette: palettes.dark, canGoUp: false }).calls)[0]).toBe(
			'Macintosh HD'
		);
		const usersId = root.nodes.find((n) => n.name === 'Users')!.id!;
		const users = mac.view(usersId, 4, MIN_FRACTION);
		expect(texts_(draw(users, { palette: palettes.dark, canGoUp: true }).calls)[0]).toBe('↑ Users');
	});

	it('writes «name size» in the header of a nested folder', () => {
		const { calls } = draw(root, { palette: palettes.dark, canGoUp: false });
		const t = texts_(calls);
		const i = t.indexOf('Users');
		expect(i).toBeGreaterThan(0);
		expect(t[i + 1]).toMatch(/GB$/);
	});

	it('writes nothing on rectangles too small for a label', () => {
		const { rects, calls } = draw(root, { palette: palettes.dark, canGoUp: false }, 300, 160);
		const t = texts_(calls);
		const small = rects.filter((r) => r.drawn && r.w < METRICS.labelMin);
		expect(small.length).toBeGreaterThan(0);
		for (const r of small) expect(t).not.toContain(r.node.name);
	});

	it('rings the selected block, dims loose files and edges large files', () => {
		const view = downloadsView();
		const file = layoutTreemap(view, W, H, METRICS).find((r) => r.node.isFile)!;
		const { calls } = draw(view, { palette: palettes.dark, canGoUp: true, selected: file.key });
		const rings = calls.filter((c) => c.op === 'stroke' && c.stroke === palettes.dark.focus.ring);
		expect(rings).toHaveLength(1);
		expect(calls.some((c) => c.op === 'fill' && c.alpha === tokens.opacity.other)).toBe(true);
	});

	it('lifts each level below the focus once more and edges every block', () => {
		const { rects, calls } = draw(root, { palette: palettes.dark, canGoUp: false });
		const lifts = calls.filter((c) => c.op === 'fill' && c.fill === palettes.dark.overlay.depth);
		const drawn = rects.filter((r) => r.drawn);
		expect(lifts).toHaveLength(drawn.reduce((a, r) => a + Math.min(r.node.level, 3), 0));
		expect(drawn.some((r) => r.node.level >= 2)).toBe(true);
		const edges = calls.filter(
			(c) => c.op === 'stroke' && c.stroke === palettes.dark.overlay['block-edge']
		);
		expect(edges).toHaveLength(drawn.length);
	});

	it('stripes what is marked', () => {
		const users = layoutTreemap(root, W, H, METRICS).find((r) => r.node.name === 'Users')!;
		const plain = draw(root, { palette: palettes.dark, canGoUp: false }).calls;
		const marked = draw(root, {
			palette: palettes.dark,
			canGoUp: false,
			marked: new Set([users.key])
		}).calls;
		const accent = (cs: typeof plain) =>
			cs.filter((c) => c.op === 'stroke' && c.stroke === tokens.usage.marked).length;
		expect(accent(plain)).toBe(0);
		expect(accent(marked)).toBe(1);
	});

	it('draws nothing for rectangles that are not drawn or have faded out', () => {
		const rects = layoutTreemap(root, W, H, METRICS).map((r, i) =>
			i === 0 ? r : { ...r, drawn: false }
		);
		const { ctx, calls } = recorder();
		drawTreemap(
			ctx,
			rects,
			W,
			H,
			texts,
			{ palette: palettes.dark, canGoUp: false },
			METRICS,
			new Measurer(ctx)
		);
		// The focus: its fill and the scrim of its inside (the focus is not lifted).
		expect(calls.filter((c) => c.op === 'fill')).toHaveLength(2);
		const faded = layoutTreemap(root, W, H, METRICS).map((r) => ({ ...r, alpha: 0 }));
		const rec = recorder();
		drawTreemap(
			rec.ctx,
			faded,
			W,
			H,
			texts,
			{ palette: palettes.dark, canGoUp: false },
			METRICS,
			new Measurer(rec.ctx)
		);
		expect(rec.calls.filter((c) => c.op === 'fill')).toHaveLength(0);
	});
});

describe('rectName', () => {
	it('names loose files in the active language', () => {
		const rects = layoutTreemap(downloadsView(), W, H, METRICS);
		const other = rects.find((r) => r.node.other)!;
		expect(rectName(other, texts, { palette: palettes.dark, canGoUp: false })).toBe(
			'Otros ficheros'
		);
	});
});
