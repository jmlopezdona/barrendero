// Drawing of the treemap on a Canvas 2D (add-treemap-view, D7). Everything visual comes from the
// tokens; this module only turns rectangles in px into canvas calls, so it is tested with the same
// recording context as the icicle. The look is the icicle's: the kind's colour, loose files
// dimmed, the file icon and edge, the white ring of the selection and the stripes of what is
// marked. A folder with its children inside gets a bright header strip with its name and size,
// and its inside covered with `overlay.scrim`, so the gap of what the view left out looks dark.
// Each level below the focus is lifted once more with `overlay.depth`, and every block has a thin
// inner edge (files a thicker one, as in the icicle), so a folder and its children stay apart
// even when they all are of the same kind.

import type { Kind } from '#lib/ipc/types.ts';
import { tokens } from '#lib/design/tokens.ts';
import {
	drawStripes,
	fileIcon,
	Measurer,
	type Ctx,
	type DrawState,
	type DrawTexts
} from '../icicle/draw.ts';
import { insideOf, labelOf, type Metrics, type Rect } from './layout.ts';
import { lineWidth, snap, snapRect } from '../pixels.ts';

const UP = '↑ ';
const HEADER_NAME_FONT = `${tokens.type.weight.semibold} ${tokens.type.size['12']}px ${tokens.type.family.sans}`;
const HEADER_SIZE_FONT = `${tokens.type.weight.medium} ${tokens.type.size['11']}px ${tokens.type.family.mono}`;
const NAME_FONT = `${tokens.type.weight.semibold} ${tokens.type.size['13']}px ${tokens.type.family.sans}`;
const SIZE_FONT = tokens.type.style['mono-sm'].font;
const HEADER_PAD_X = tokens.space['8'];
const HEADER_GAP = tokens.space['6'];
const PAD_X = tokens.space['8'];
const PAD_Y = tokens.space['6'];
const LINE_GAP = tokens.space['2'];
const NAME_LINE = tokens.type.size['13'] * tokens.type['line-height'].tight;
const ICON = tokens.icon['12'];
const ICON_GAP = tokens.space['4'];
const RADIUS = tokens.treemap.radius;
const RING = tokens.stroke['3'];
const EDGE = tokens.stroke['2'];
/** Levels below the focus that are lifted once more; deeper ones keep the third lift. */
const MAX_LIFTS = 3;

/** Name shown on a rectangle. */
export function rectName(r: Rect, texts: DrawTexts, state: DrawState): string {
	if (r.node.other) return texts.other;
	if (r.node.parent !== null && r.node.parent !== undefined) return r.node.name;
	// The focus: the root is named as the drive; any other focus goes up from its header.
	return state.canGoUp ? UP + r.node.name : texts.root;
}

/**
 * Draws the rectangles (one frame) on a context already scaled to CSS px, clipped to
 * `width` × `height`.
 */
export function drawTreemap(
	ctx: Ctx,
	rects: readonly Rect[],
	width: number,
	height: number,
	texts: DrawTexts,
	state: DrawState,
	metrics: Metrics,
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
	for (const r of rects) {
		if (!r.drawn || r.w <= 0 || r.h <= 0 || r.alpha <= 0) continue;
		if (r.x + r.w < 0 || r.x > width || r.y + r.h < 0 || r.y > height) continue;
		drawRect(ctx, r, texts, state, metrics, measurer);
	}
	ctx.restore();
}

function drawRect(
	ctx: Ctx,
	r: Rect,
	texts: DrawTexts,
	state: DrawState,
	metrics: Metrics,
	m: Measurer
) {
	// Both ends on physical pixels, so that edges are lines and not blurred bands
	// (fix-crisp-map-edges, D2). The layout keeps its fractions: only the drawing moves.
	const dpr = state.dpr ?? 1;
	const s = snapRect(r.x, r.y, r.w, r.h, dpr);
	const radius = Math.min(RADIUS, s.w / 2, s.h / 2);
	ctx.save();
	ctx.globalAlpha = r.alpha * (r.node.other ? tokens.opacity.other : 1);
	if (state.hovered === r.key && 'filter' in ctx) ctx.filter = 'brightness(1.12)';
	ctx.fillStyle = tokens.kind[r.node.kind as Kind];
	ctx.beginPath();
	ctx.roundRect(s.x, s.y, s.w, s.h, radius);
	ctx.fill();
	// One lift per level below the focus, up to `MAX_LIFTS`: deeper, the colours would wash out,
	// and the edges and headers already tell those levels apart.
	ctx.fillStyle = state.palette.overlay.depth;
	for (let level = 0; level < Math.min(r.node.level, MAX_LIFTS); level++) ctx.fill();
	if (state.marked?.has(r.key)) drawStripes(ctx, s.x, s.y, s.w, s.h, radius);
	if ('filter' in ctx) ctx.filter = 'none';

	if (r.nested) {
		const box = insideOf(r, metrics);
		if (box.w > 0 && box.h > 0) {
			const inside = snapRect(box.x, box.y, box.w, box.h, dpr);
			ctx.fillStyle = state.palette.overlay.scrim;
			ctx.beginPath();
			ctx.rect(inside.x, inside.y, inside.w, inside.h);
			ctx.fill();
		}
	}

	// The inner edge, as in the icicle: the white ring when selected and the edge of a file. Not
	// on folders: a darker band between a block's colour and the dark gap around it reads as a
	// blurred edge (fix-crisp-map-edges, D6); the dark gaps already tell the blocks apart.
	const selected = state.selected === r.key;
	const ring = selected ? lineWidth(RING, dpr) : 0;
	if (selected || r.node.isFile) {
		const edge = selected ? ring : lineWidth(EDGE, dpr);
		ctx.strokeStyle = selected ? state.palette.focus.ring : state.palette.overlay['block-edge'];
		ctx.lineWidth = edge;
		ctx.beginPath();
		ctx.roundRect(
			s.x + edge / 2,
			s.y + edge / 2,
			Math.max(s.w - edge, 0),
			Math.max(s.h - edge, 0),
			Math.max(radius - edge / 2, 0)
		);
		ctx.stroke();
	}

	const label = labelOf(r, metrics);
	if (label !== 'none') {
		ctx.beginPath();
		ctx.rect(s.x, s.y, s.w, s.h);
		ctx.clip();
		ctx.fillStyle = state.palette.text['on-kind'];
		if (label === 'header') {
			// The part of the strip that shows: under the ring when selected, down to where the
			// inside starts (on physical pixels, as the scrim).
			const bottom = snap(r.y + metrics.header, dpr);
			drawHeader(ctx, r, s.y + ring, bottom - s.y - ring, texts, state, m);
		} else drawLeaf(ctx, r, label === 'two', texts, state, m);
	}
	ctx.restore();
}

/**
 * «name · size» in one line in the header strip; the size only if it fits after the name. The
 * line is centred by its capitals in the part of the strip that shows, from `top` and `height`
 * px high, not by its line box (fix-treemap-header-text, D1, D2); name and size share the
 * baseline.
 */
function drawHeader(
	ctx: Ctx,
	r: Rect,
	top: number,
	height: number,
	texts: DrawTexts,
	state: DrawState,
	m: Measurer
) {
	const room = r.w - HEADER_PAD_X * 2;
	if (room <= 0) return;
	const name = m.fit(HEADER_NAME_FONT, rectName(r, texts, state), room);
	if (!name) return;
	const baseline = snap(top + (height + m.capHeight(HEADER_NAME_FONT)) / 2, state.dpr ?? 1);
	ctx.textBaseline = 'alphabetic';
	ctx.font = HEADER_NAME_FONT;
	ctx.fillText(name, r.x + HEADER_PAD_X, baseline);
	const used = m.width(HEADER_NAME_FONT, name) + HEADER_GAP;
	const size = texts.size(r.node.bytes);
	if (used + m.width(HEADER_SIZE_FONT, size) <= room) {
		ctx.font = HEADER_SIZE_FONT;
		ctx.fillText(size, r.x + HEADER_PAD_X + used, baseline);
	}
}

/** The name (with the file icon) and, with room for two lines, the size under it. */
function drawLeaf(
	ctx: Ctx,
	r: Rect,
	twoLines: boolean,
	texts: DrawTexts,
	state: DrawState,
	m: Measurer
) {
	const room = r.w - PAD_X * 2;
	if (room <= 0) return;
	let x = r.x + PAD_X;
	const y = r.y + PAD_Y;
	let nameRoom = room;
	const icon = r.node.isFile ? fileIcon() : undefined;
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
	const name = m.fit(NAME_FONT, rectName(r, texts, state), nameRoom);
	if (name) {
		ctx.font = NAME_FONT;
		ctx.fillText(name, x, y);
	}
	if (!twoLines) return;
	// A size is not cut: it is written whole or not at all.
	const size = texts.size(r.node.bytes);
	if (m.width(SIZE_FONT, size) <= room) {
		ctx.font = SIZE_FONT;
		ctx.fillText(size, r.x + PAD_X, y + NAME_LINE + LINE_GAP);
	}
}
