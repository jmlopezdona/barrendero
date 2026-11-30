import { describe, expect, it } from 'vitest';
import { palettes, tokens } from '#lib/design/tokens.ts';
import { MIN_FRACTION, MockTree, TREE_FIXTURES } from '#lib/ipc/mock-tree.ts';
import type { View } from '#lib/ipc/types.ts';
import { Measurer, type Ctx } from '../icicle/draw.ts';
import { drawTreemap, rectName } from './draw.ts';
import { insideOf, layoutTreemap, METRICS, type Rect } from './layout.ts';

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
		// Names that only small rectangles have (the tree has two «Library»).
		const big = new Set(
			rects.filter((r) => r.drawn && r.w >= METRICS.labelMin).map((r) => r.node.name)
		);
		for (const r of small) if (!big.has(r.node.name)) expect(t).not.toContain(r.node.name);
	});

	it('rings the selected block, dims loose files and edges large files', () => {
		const view = downloadsView();
		const file = layoutTreemap(view, W, H, METRICS).find((r) => r.node.isFile)!;
		const { calls } = draw(view, { palette: palettes.dark, canGoUp: true, selected: file.key });
		const rings = calls.filter((c) => c.op === 'stroke' && c.stroke === palettes.dark.focus.ring);
		expect(rings).toHaveLength(1);
		expect(calls.some((c) => c.op === 'fill' && c.alpha === tokens.opacity.other)).toBe(true);
	});

	it('lifts each level below the focus once more and edges only the files, as the icicle', () => {
		const { rects, calls } = draw(root, { palette: palettes.dark, canGoUp: false });
		const lifts = calls.filter((c) => c.op === 'fill' && c.fill === palettes.dark.overlay.depth);
		const drawn = rects.filter((r) => r.drawn);
		expect(lifts).toHaveLength(drawn.reduce((a, r) => a + Math.min(r.node.level, 3), 0));
		expect(drawn.some((r) => r.node.level >= 2)).toBe(true);
		const edges = calls.filter(
			(c) => c.op === 'stroke' && c.stroke === palettes.dark.overlay['block-edge']
		);
		// No edge on folders (fix-crisp-map-edges, D6): a darker band read as a blurred edge.
		expect(edges).toHaveLength(drawn.filter((r) => r.node.isFile).length);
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

describe('drawTreemap on physical pixels (fix-crisp-map-edges)', () => {
	const whole = (v: unknown, dpr: number) => {
		const p = (v as number) * dpr;
		return Math.abs(p - Math.round(p)) < 1e-6;
	};

	for (const dpr of [2, 1.5]) {
		it(`puts the fills, the scrim and the edges of the blocks on physical pixels at ${dpr}×`, () => {
			// A fractional width, as the map column has with the panel beside it.
			const { rects, calls } = draw(
				root,
				{ palette: palettes.dark, canGoUp: false, selected: undefined, dpr },
				989.64,
				518.5
			);
			expect(rects.some((r) => r.drawn && !whole(r.x, dpr))).toBe(true);
			// Every shape but the first, which clips the whole (fractional) map.
			const shapes = calls.filter((c) => c.op === 'roundRect' || c.op === 'rect').slice(1);
			expect(shapes.length).toBeGreaterThan(rects.filter((r) => r.drawn).length);
			for (const c of shapes) {
				const [x, y, w, h] = c.args as number[];
				// The edge is inside the snapped rectangle, half its (whole) width in.
				expect([x, y, x + w, y + h].every((v) => whole(v, dpr) || whole(v + 0.5 / dpr, dpr))).toBe(
					true
				);
			}
		});

		it(`keeps the gaps between siblings even at ${dpr}×`, () => {
			const { rects } = draw(root, { palette: palettes.dark, canGoUp: false, dpr }, 989.64);
			// The focus's children are side by side: the gaps between their fills differ by at most
			// one physical pixel from the layout's gap.
			const kids = rects
				.filter((r) => r.drawn && r.node.parent === 0)
				.sort((a, b) => a.y - b.y || a.x - b.x);
			const rows = kids.filter((r) => Math.abs(r.y - kids[0].y) < 1e-6);
			const snapped = rows.map((r) => ({
				x0: Math.round(r.x * dpr) / dpr,
				x1: Math.round((r.x + r.w) * dpr) / dpr
			}));
			for (let i = 1; i < snapped.length; i++) {
				const gap = snapped[i].x0 - snapped[i - 1].x1;
				expect(Math.abs(gap - METRICS.gap)).toBeLessThanOrEqual(1 / dpr + 1e-9);
			}
		});
	}

	it('draws the edges and the ring as whole physical pixels', () => {
		for (const dpr of [1, 1.5, 2]) {
			const { ctx } = recorder();
			const rects = layoutTreemap(root, 989.64, 518.5, METRICS);
			const widths: number[] = [];
			const stroke = ctx.stroke;
			(ctx as Record<string, unknown>).stroke = (...args: unknown[]) => {
				if (args.length === 0) widths.push(ctx.lineWidth);
				(stroke as (...a: unknown[]) => void)(...args);
			};
			drawTreemap(
				ctx,
				rects,
				989.64,
				518.5,
				texts,
				{ palette: palettes.dark, canGoUp: false, selected: rects[1].key, dpr },
				METRICS,
				new Measurer(ctx)
			);
			expect(widths.length).toBeGreaterThan(0);
			expect(widths.every((w) => whole(w, dpr) && w * dpr >= 1)).toBe(true);
		}
	});
});

describe('drawTreemap header text (fix-treemap-header-text)', () => {
	/** Capitals of 8.73 px, not a round number, as a real font measures them. */
	const CAP = 8.73;
	const headerTexts = (dpr: number, view: View, selected?: (rects: Rect[]) => string) => {
		const { ctx, calls } = recorder();
		const measure = ctx.measureText;
		(ctx as Record<string, unknown>).measureText = (text: string) => ({
			...(measure as (t: string) => TextMetrics)(text),
			width: [...text].length * 7,
			actualBoundingBoxAscent: CAP
		});
		const lines: { text: string; y: number; baseline: string }[] = [];
		const fillText = ctx.fillText;
		(ctx as Record<string, unknown>).fillText = (...args: unknown[]) => {
			lines.push({ text: args[0] as string, y: args[2] as number, baseline: ctx.textBaseline });
			(fillText as (...a: unknown[]) => void)(...args);
		};
		const rects = layoutTreemap(view, 989.64, 518.5, METRICS);
		drawTreemap(
			ctx,
			rects,
			989.64,
			518.5,
			texts,
			{ palette: palettes.dark, canGoUp: true, selected: selected?.(rects), dpr },
			METRICS,
			new Measurer(ctx)
		);
		return { rects, lines, calls };
	};
	const usersView = () =>
		mac.view(root.nodes.find((n) => n.name === 'Users')!.id!, 4, MIN_FRACTION);

	for (const dpr of [2, 2.1]) {
		const snap = (v: number) => Math.round(v * dpr) / dpr;
		const ring = Math.max(1, Math.round(tokens.stroke['3'] * dpr)) / dpr;
		const centred = (r: Rect, line: { y: number }, selected: boolean) => {
			const top = snap(r.y) + (selected ? ring : 0);
			const bottom = snap(r.y + METRICS.header);
			const above = line.y - CAP - top;
			const below = bottom - line.y;
			expect(above).toBeGreaterThan(0);
			expect(Math.abs(above - below)).toBeLessThanOrEqual(1 / dpr + 1e-9);
			// On a physical pixel.
			expect(Math.abs(line.y * dpr - Math.round(line.y * dpr))).toBeLessThan(1e-6);
		};

		it(`centres the capitals of a folder's header in its strip at ${dpr}×`, () => {
			const { rects, lines } = headerTexts(dpr, root);
			const users = rects.find((r) => r.drawn && r.nested && r.node.name === 'Users')!;
			const i = lines.findIndex((l) => l.text === 'Users');
			expect(i).toBeGreaterThan(0);
			expect(lines[i].baseline).toBe('alphabetic');
			centred(users, lines[i], false);
			// The size on the same baseline.
			expect(lines[i + 1].text).toMatch(/GB$/);
			expect(lines[i + 1].y).toBe(lines[i].y);
		});

		it(`centres the selected focus's header under its ring at ${dpr}×`, () => {
			const { rects, lines, calls } = headerTexts(dpr, usersView(), (rs) => rs[0].key);
			expect(calls.some((c) => c.op === 'stroke' && c.stroke === palettes.dark.focus.ring)).toBe(
				true
			);
			expect(lines[0].text).toBe('↑ Users');
			centred(rects[0], lines[0], true);
			expect(lines[1].y).toBe(lines[0].y);
		});
	}
});
