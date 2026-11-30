// Drawing of the icicle on a Canvas 2D (add-icicle-explorer, D4). Everything visual comes from
// the tokens (`tokens.ts`); this module only turns blocks in px into canvas calls, so it is
// tested with a recording context.

import type { Kind } from '#lib/ipc/types.ts';
import { tokens, type Palette } from '#lib/design/tokens.ts';
import type { PxBlock } from './layout.ts';
import { lineWidth, snapRect } from '../pixels.ts';

export type DrawTexts = {
	/** Name of the loose files block («Otros ficheros»). */
	other: string;
	/** Name of the scanned root, shown instead of its path («Macintosh HD»). */
	root: string;
	/** Already formatted size of a block. */
	size: (bytes: number) => string;
};

export type DrawState = {
	/**
	 * The colours of the theme on screen (add-light-theme, D7): the ring of the selection, the
	 * edges and the text on the blocks. The kinds and the stripes are the same in both themes.
	 */
	palette: Palette;
	/** Key of the selected block (`focus.ring`). */
	selected?: string;
	/** Key of the block under the pointer (slightly brighter). */
	hovered?: string;
	/** The focus is not the root: its name starts with «↑ » (a click goes up). */
	canGoUp: boolean;
	/**
	 * Keys of the blocks marked for deletion or inside a marked folder (add-deletion-cart, D7):
	 * striped with `usage.marked`.
	 */
	marked?: ReadonlySet<string>;
	/**
	 * Physical pixels per CSS px (fix-crisp-map-edges, D2): the edges of the blocks are snapped to
	 * them. Without it, 1 (whole CSS px).
	 */
	dpr?: number;
};

/** The canvas calls the drawing uses: a real context or a recording one in the tests. */
export type Ctx = Pick<
	CanvasRenderingContext2D,
	| 'save'
	| 'restore'
	| 'beginPath'
	| 'roundRect'
	| 'rect'
	| 'clip'
	| 'fill'
	| 'stroke'
	| 'fillText'
	| 'measureText'
	| 'clearRect'
	| 'moveTo'
	| 'lineTo'
	| 'translate'
	| 'scale'
	| 'setTransform'
> & {
	fillStyle: string | CanvasGradient | CanvasPattern;
	strokeStyle: string | CanvasGradient | CanvasPattern;
	lineWidth: number;
	globalAlpha: number;
	font: string;
	textBaseline: CanvasTextBaseline;
	filter?: string;
	stroke(path?: Path2D): void;
};

const UP = '↑ ';
const ELLIPSIS = '…';
const NAME_FONT = `${tokens.type.weight.semibold} ${tokens.type.size['13']}px ${tokens.type.family.sans}`;
const SIZE_FONT = tokens.type.style['mono-sm'].font;
const PAD_X = tokens.space['10'];
const PAD_Y = tokens.space['8'];
const LINE_GAP = tokens.space['2'];
const ICON = tokens.icon['12'];
const ICON_GAP = tokens.space['4'];
const NAME_LINE = tokens.type.size['13'] * tokens.type['line-height'].tight;
const RADIUS = tokens.radius['6'];
const RING = tokens.stroke['3'];
const EDGE = tokens.stroke['2'];
const STRIPE = tokens.icicle.stripe;

/** Lucide `file` (24 × 24), the same icon as the legend's. */
const FILE_PATHS = [
	'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z',
	'M14 2v4a2 2 0 0 0 2 2h4'
];
let filePaths: Path2D[] | undefined;
export function fileIcon(): Path2D[] | undefined {
	if (typeof Path2D === 'undefined') return undefined;
	filePaths ??= FILE_PATHS.map((d) => new Path2D(d));
	return filePaths;
}

/** Inter's cap height as a fraction of the font size. */
const CAP_RATIO = 0.72;

/** The size in px of a CSS `font` shorthand («600 12px Inter, …»). */
function fontSize(font: string): number {
	const m = /(\d+(?:\.\d+)?)px/.exec(font);
	return m ? Number(m[1]) : 0;
}

/** Text widths by font and text: labels repeat on every frame of an animation. */
export class Measurer {
	private cache = new Map<string, number>();
	private caps = new Map<string, number>();
	constructor(private ctx: Ctx) {}

	width(font: string, text: string): number {
		const key = `${font}\u0000${text}`;
		let w = this.cache.get(key);
		if (w === undefined) {
			this.ctx.font = font;
			w = this.ctx.measureText(text).width;
			if (this.cache.size > 5000) this.cache.clear();
			this.cache.set(key, w);
		}
		return w;
	}

	/**
	 * Height of the capitals of `font` (the ascent of «H» as drawn), to centre a line by its
	 * letters and not by its line box (fix-treemap-header-text, D1). Without
	 * `actualBoundingBoxAscent`, Inter's cap height: 0.72 × the font size.
	 */
	capHeight(font: string): number {
		let h = this.caps.get(font);
		if (h === undefined) {
			this.ctx.font = font;
			const ascent = this.ctx.measureText('H').actualBoundingBoxAscent;
			h = typeof ascent === 'number' && ascent > 0 ? ascent : CAP_RATIO * fontSize(font);
			this.caps.set(font, h);
		}
		return h;
	}

	/** The text, cut with «…» to fit `max` px (empty if not even the ellipsis fits). */
	fit(font: string, text: string, max: number): string {
		if (this.width(font, text) <= max) return text;
		const chars = [...text];
		let lo = 0;
		let hi = chars.length;
		while (lo < hi) {
			const mid = (lo + hi + 1) >> 1;
			if (this.width(font, chars.slice(0, mid).join('') + ELLIPSIS) <= max) lo = mid;
			else hi = mid - 1;
		}
		return lo === 0 && this.width(font, ELLIPSIS) > max
			? ''
			: chars.slice(0, lo).join('') + ELLIPSIS;
	}
}

/** Name shown on a block. */
export function blockName(b: PxBlock, texts: DrawTexts, state: DrawState): string {
	if (b.node.other) return texts.other;
	if (b.node.parent !== null) return b.node.name;
	// The focus: the root is named as the drive; any other focus goes up on click.
	return state.canGoUp ? UP + b.node.name : texts.root;
}

/**
 * Draws the blocks on a context already scaled to CSS px. `width` × `height` is the area to
 * clear and clip (blocks moving in or out of it during an animation are cut at its edges).
 */
export function drawIcicle(
	ctx: Ctx,
	blocks: readonly PxBlock[],
	width: number,
	height: number,
	texts: DrawTexts,
	state: DrawState,
	measurer: Measurer
): void {
	// The whole map on physical pixels too: a fractional clip would cut the last column of
	// pixels of a block whose edge was snapped outwards (fix-crisp-map-edges, D2).
	const map = snapRect(0, 0, width, height, state.dpr ?? 1);
	ctx.clearRect(0, 0, map.w, map.h);
	ctx.save();
	ctx.beginPath();
	ctx.rect(0, 0, map.w, map.h);
	ctx.clip();
	ctx.textBaseline = 'top';
	for (const b of blocks) {
		if (b.pw <= 0 || b.ph <= 0 || b.alpha <= 0) continue;
		if (b.px + b.pw < 0 || b.px > width || b.py + b.ph < 0 || b.py > height) continue;
		drawBlock(ctx, b, texts, state, measurer);
	}
	ctx.restore();
}

function drawBlock(ctx: Ctx, b: PxBlock, texts: DrawTexts, state: DrawState, m: Measurer) {
	// Both ends on physical pixels, so that edges are lines and not blurred bands
	// (fix-crisp-map-edges, D2). The layout keeps its fractions: only the drawing moves.
	const dpr = state.dpr ?? 1;
	const s = snapRect(b.px, b.py, b.pw, b.ph, dpr);
	const radius = Math.min(RADIUS, s.w / 2, s.h / 2);
	ctx.save();
	ctx.globalAlpha = b.alpha * (b.node.other ? tokens.opacity.other : 1);
	if (state.hovered === b.key && 'filter' in ctx) ctx.filter = 'brightness(1.12)';
	ctx.fillStyle = tokens.kind[b.node.kind as Kind];
	ctx.beginPath();
	ctx.roundRect(s.x, s.y, s.w, s.h, radius);
	ctx.fill();
	if (state.marked?.has(b.key)) drawStripes(ctx, s.x, s.y, s.w, s.h, radius);
	if ('filter' in ctx) ctx.filter = 'none';

	if (state.selected === b.key || b.node.isFile) {
		const width = lineWidth(state.selected === b.key ? RING : EDGE, dpr);
		ctx.strokeStyle =
			state.selected === b.key ? state.palette.focus.ring : state.palette.overlay['block-edge'];
		ctx.lineWidth = width;
		ctx.beginPath();
		ctx.roundRect(
			s.x + width / 2,
			s.y + width / 2,
			Math.max(s.w - width, 0),
			Math.max(s.h - width, 0),
			Math.max(radius - width / 2, 0)
		);
		ctx.stroke();
	}

	if (b.showLabel) drawLabel(ctx, b, s, texts, state, m);
	ctx.restore();
}

/**
 * Marked: stripes of `usage.marked` at 135° over the kind's colour, each `icicle.stripe` wide with a
 * gap as wide (as `repeating-linear-gradient(135deg, kind 0 7px, usage.marked 7px 14px)` in the
 * canvas; it was `accent` until add-light-theme, the same colour in the dark theme). It
 * does not depend on the colour alone (RNF-7). Shared with the treemap (add-treemap-view, D7).
 */
export function drawStripes(
	ctx: Ctx,
	px: number,
	py: number,
	pw: number,
	ph: number,
	radius: number
) {
	ctx.save();
	ctx.beginPath();
	ctx.roundRect(px, py, pw, ph, radius);
	ctx.clip();
	ctx.strokeStyle = tokens.usage.marked;
	ctx.lineWidth = STRIPE;
	// Lines going up to the right, `2 × stripe` apart across them: √2 times that along x.
	const step = STRIPE * 2 * Math.SQRT2;
	ctx.beginPath();
	for (let x = px - ph; x < px + pw + step; x += step) {
		ctx.moveTo(x, py + ph);
		ctx.lineTo(x + ph, py);
	}
	ctx.stroke();
	ctx.restore();
}

function drawLabel(
	ctx: Ctx,
	b: PxBlock,
	clip: { x: number; y: number; w: number; h: number },
	texts: DrawTexts,
	state: DrawState,
	m: Measurer
) {
	const pad = b.padded ? PAD_X : 0;
	const room = b.pw - pad * 2;
	if (room <= 0) return;
	ctx.beginPath();
	ctx.rect(clip.x, clip.y, clip.w, clip.h);
	ctx.clip();
	ctx.fillStyle = state.palette.text['on-kind'];
	let x = b.px + pad;
	const y = b.py + (b.padded ? PAD_Y : 0);
	let nameRoom = room;
	const icon = b.node.isFile ? fileIcon() : undefined;
	if (icon) {
		ctx.save();
		ctx.translate(x, y + (NAME_LINE - ICON) / 2);
		ctx.scale(ICON / 24, ICON / 24);
		ctx.strokeStyle = state.palette.text['on-kind'];
		ctx.lineWidth = tokens.stroke['2'];
		for (const p of icon) ctx.stroke(p);
		ctx.restore();
		x += ICON + ICON_GAP;
		nameRoom -= ICON + ICON_GAP;
	}
	const name = m.fit(NAME_FONT, blockName(b, texts, state), nameRoom);
	if (name) {
		ctx.font = NAME_FONT;
		ctx.fillText(name, x, y);
	}
	const size = m.fit(SIZE_FONT, texts.size(b.node.bytes), room);
	if (size && b.ph >= PAD_Y + NAME_LINE + LINE_GAP + tokens.type.size['12']) {
		ctx.font = SIZE_FONT;
		ctx.fillText(size, b.px + pad, y + NAME_LINE + LINE_GAP);
	}
}
