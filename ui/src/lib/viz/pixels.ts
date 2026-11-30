// Physical pixels for the map canvases (fix-crisp-map-edges). The icicle and the treemap are laid
// out in CSS px with fractions; drawn as they are, a canvas sized from a rounded width is rescaled
// by the browser and the 1 px edges fall between two physical pixels, so everything looks soft.
// Here: where to put the canvas and how big its bitmap is so that it is never rescaled, and how to
// snap the edges of a block to physical pixels. Pure functions, plus `watchBox`, the only one that
// touches the DOM.
//
// Two ways to fit the canvas, by engine (D1). Chromium (WebView2 on Windows) puts a canvas on a
// physical pixel by itself and says how many it covers (`devicePixelContentBoxSize`): the canvas
// fills the stage as it is and its bitmap is that size; moving it ourselves would put it half a
// pixel off (seen with Windows' text size at 105 %, a ratio of 2.1). WebKit (macOS) does not say:
// the canvas is moved onto the next physical pixel and sized in whole physical pixels.

/** Where the canvas goes inside its stage and the size of its bitmap. */
export type CanvasBox = {
	/** Size of the stage in CSS px, with fractions: the layout uses it as it is. */
	width: number;
	height: number;
	/** Offset of the canvas from the stage's corner, so that it starts on a physical pixel. */
	left: number;
	top: number;
	/** CSS size of the canvas: a whole number of physical pixels, covering the stage. */
	cssWidth: number;
	cssHeight: number;
	/** Size of the bitmap in physical pixels: `cssWidth × dpr`, exactly. */
	pixelWidth: number;
	pixelHeight: number;
	dpr: number;
};

export const EMPTY_BOX: CanvasBox = {
	width: 0,
	height: 0,
	left: 0,
	top: 0,
	cssWidth: 0,
	cssHeight: 0,
	pixelWidth: 0,
	pixelHeight: 0,
	dpr: 1
};

/** Below this, a value is taken as a whole number of physical pixels (float noise). */
const EPSILON = 1e-3;

/** `v` (in physical px) up to a whole pixel, ignoring float noise. */
function ceilPx(v: number): number {
	const r = Math.round(v);
	return Math.abs(v - r) < EPSILON ? r : Math.ceil(v);
}

/** What the engine says a canvas covers: its CSS size then and the physical pixels of it. */
export type EnginePixels = { cssWidth: number; cssHeight: number; width: number; height: number };

/**
 * Whether the engine's `devicePixelContentBoxSize` can be trusted: it is the CSS size times the
 * ratio, give or take the pixel it rounds. An emulated ratio (Playwright's `deviceScaleFactor`)
 * gives the CSS size instead.
 */
export function trustsEngine(px: EnginePixels, dpr: number): boolean {
	return (
		px.width > 0 &&
		px.height > 0 &&
		Math.abs(px.width - px.cssWidth * dpr) <= 1 &&
		Math.abs(px.height - px.cssHeight * dpr) <= 1
	);
}

/**
 * The canvas box for a stage at `rect` (viewport CSS px, with fractions) with `dpr` physical
 * pixels per CSS px. With `engine` (what the engine says the canvas covers, when it can be
 * trusted), the canvas fills the stage and its bitmap is the engine's size once measured at the
 * stage's size. Otherwise the canvas moves into the stage up to the next physical pixel and is a
 * whole number of physical pixels big, at least as big as the stage: it may stick out by less than
 * one physical pixel past the right and bottom edges, over the map's padding.
 */
export function canvasBox(
	rect: { left: number; top: number; width: number; height: number },
	dpr: number,
	engine?: EnginePixels
): CanvasBox {
	const d = dpr > 0 ? dpr : 1;
	if (engine && trustsEngine(engine, d)) {
		// The canvas stays where it is (the engine puts it on a physical pixel) and is a whole
		// number of physical pixels big, so the bitmap is never stretched by a fraction of one.
		const width = Math.max(rect.width, 0);
		const height = Math.max(rect.height, 0);
		const cssWidth = Math.round(width * d) / d;
		const cssHeight = Math.round(height * d) / d;
		// Measured at this size, give or take the 1/64 px layout rounds to.
		const measured =
			Math.abs(engine.cssWidth - cssWidth) < 0.02 && Math.abs(engine.cssHeight - cssHeight) < 0.02;
		return {
			width,
			height,
			left: 0,
			top: 0,
			cssWidth,
			cssHeight,
			pixelWidth: measured ? engine.width : Math.round(width * d),
			pixelHeight: measured ? engine.height : Math.round(height * d),
			dpr: d
		};
	}
	const left = (ceilPx(rect.left * d) - rect.left * d) / d;
	const top = (ceilPx(rect.top * d) - rect.top * d) / d;
	const width = Math.max(rect.width, 0);
	const height = Math.max(rect.height, 0);
	const pixelWidth = width > 0 ? ceilPx(width * d) : 0;
	const pixelHeight = height > 0 ? ceilPx(height * d) : 0;
	return {
		width,
		height,
		left,
		top,
		cssWidth: pixelWidth / d,
		cssHeight: pixelHeight / d,
		pixelWidth,
		pixelHeight,
		dpr: d
	};
}

function sameBox(a: CanvasBox, b: CanvasBox): boolean {
	return (
		a.width === b.width &&
		a.height === b.height &&
		a.left === b.left &&
		a.top === b.top &&
		a.pixelWidth === b.pixelWidth &&
		a.pixelHeight === b.pixelHeight &&
		a.dpr === b.dpr
	);
}

/** `v` (CSS px from the canvas's corner) on the nearest physical pixel. */
export function snap(v: number, dpr: number): number {
	return Math.round(v * dpr) / dpr;
}

/** A rectangle with both its ends snapped: the gaps between neighbours stay even. */
export function snapRect(
	x: number,
	y: number,
	w: number,
	h: number,
	dpr: number
): { x: number; y: number; w: number; h: number } {
	const x0 = snap(x, dpr);
	const y0 = snap(y, dpr);
	return {
		x: x0,
		y: y0,
		w: Math.max(snap(x + w, dpr) - x0, 0),
		h: Math.max(snap(y + h, dpr) - y0, 0)
	};
}

/** A line `edge` CSS px wide as a whole number of physical pixels, at least one. */
export function lineWidth(edge: number, dpr: number): number {
	return Math.max(1, Math.round(edge * dpr)) / dpr;
}

/**
 * Calls `onchange` with the canvas box of `stage` now and whenever it changes: its size (a
 * `ResizeObserver`), its position on the physical pixel grid (scrolling), the pixel ratio (the
 * window goes to another monitor) or the physical pixels the engine says `canvas` covers.
 * `measure` checks again on demand (before drawing: the map may have moved without changing
 * size); `stop` stops watching.
 */
export function watchBox(
	stage: HTMLElement,
	canvas: HTMLCanvasElement,
	onchange: (box: CanvasBox) => void
): { measure: () => void; stop: () => void } {
	let current = EMPTY_BOX;
	let media: MediaQueryList | undefined;
	let engine: EnginePixels | undefined;
	const measure = () => {
		const dpr = window.devicePixelRatio || 1;
		const next = canvasBox(stage.getBoundingClientRect(), dpr, engine);
		if (sameBox(current, next)) return;
		current = next;
		onchange(next);
	};
	const watchRatio = () => {
		media?.removeEventListener('change', onRatio);
		media = window.matchMedia?.(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
		media?.addEventListener('change', onRatio);
	};
	const onRatio = () => {
		watchRatio();
		measure();
	};
	const observer = new ResizeObserver(measure);
	observer.observe(stage);
	// Chromium only: the physical pixels the canvas covers, measured at its CSS size then.
	const pixels = new ResizeObserver((entries) => {
		const entry = entries[0];
		const device = entry?.devicePixelContentBoxSize?.[0];
		const css = entry?.contentBoxSize?.[0];
		if (!device || !css) return;
		engine = {
			cssWidth: canvas.getBoundingClientRect().width,
			cssHeight: canvas.getBoundingClientRect().height,
			width: device.inlineSize,
			height: device.blockSize
		};
		measure();
	});
	try {
		pixels.observe(canvas, { box: 'device-pixel-content-box' });
	} catch {
		// WebKit: no such box; the canvas is fitted by hand.
	}
	window.addEventListener('scroll', measure, { capture: true, passive: true });
	window.addEventListener('resize', measure, { passive: true });
	watchRatio();
	measure();
	return {
		measure,
		stop: () => {
			observer.disconnect();
			pixels.disconnect();
			window.removeEventListener('scroll', measure, { capture: true });
			window.removeEventListener('resize', measure);
			media?.removeEventListener('change', onRatio);
		}
	};
}
