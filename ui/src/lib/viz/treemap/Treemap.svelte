<!--
  Treemap (add-treemap-view, D4; 02-arquitectura §6): the same view as the icicle drawn as nested
  rectangles on a Canvas 2D, animated between views, with an accessible layer of buttons on top
  (one per drawn block, a single Tab stop and the keys of keys.ts) and a tooltip under the block
  the pointer is on. The same properties as Icicle.svelte, without the depth: no IPC and no texts
  of its own. It fills the height its container gives it (never less than `treemap.min-height`).
-->
<script lang="ts">
	import { palette, theme } from '#lib/design/theme.svelte.ts';
	import { tick, untrack } from 'svelte';
	import Tooltip from '#lib/components/Tooltip.svelte';
	import { resizeDuration, tokens } from '#lib/design/tokens.ts';
	import type { NodeId, View } from '#lib/ipc/types.ts';
	import { Measurer, type DrawTexts } from '../icicle/draw.ts';
	import { canEnter } from '../icicle/keys.ts';
	import { cubicBezier } from '../icicle/tween.ts';
	import { drawTreemap } from './draw.ts';
	import { hitAt } from './hit.ts';
	import { treemapKeyAction } from './keys.ts';
	import { layoutTreemap, METRICS, type Rect } from './layout.ts';
	import { EMPTY_BOX, watchBox, type CanvasBox } from '../pixels.ts';
	import { frameAt, transition } from './tween.ts';

	type Tip = { name: string; size: string; path: string };

	type Props = {
		view: View;
		/**
		 * Index of the selected block in `view.nodes`; `undefined` when the selection has no block
		 * (a child too small for the view, selected in the panel's list).
		 */
		selected: number | undefined;
		/** The focus is not the root: a click on its header goes up. */
		canGoUp: boolean;
		texts: DrawTexts;
		/** Accessible name of the whole treemap. */
		label: string;
		/** Accessible name of a block. */
		blockLabel: (index: number) => string;
		tooltip: (index: number) => Tip;
		/**
		 * Whether the block under the pointer shows its tooltip (add-tooltip-toggle, D3). Off, only
		 * the tooltip goes: the block is still highlighted and answers the same. On by default.
		 */
		tooltips?: boolean;
		/** Said by the screen reader when it changes («Mostrando Users»). */
		announcement: string;
		onselect: (index: number) => void;
		onenter: (id: NodeId) => void;
		onup: () => void;
		/**
		 * Asks for the context menu of a block: right click at the pointer, or Mayús+F10 / the menu
		 * key at the bottom-left corner of the block. `x` and `y` are in viewport coordinates;
		 * `origin` is the block's button, to give the focus back.
		 */
		oncontextmenu?: (index: number, x: number, y: number, origin: HTMLElement) => void;
		/** Indices of the blocks marked for deletion or inside a marked folder (striped). */
		marked?: ReadonlySet<number>;
		/** Espacio on a block: mark or unmark it. */
		onmark?: (index: number) => void;
		/** Time spent drawing each frame, in ms (RNF-2 measurement). */
		onframe?: (ms: number) => void;
	};

	let {
		view,
		selected,
		canGoUp,
		texts,
		label,
		blockLabel,
		tooltip,
		tooltips = true,
		announcement,
		onselect,
		onenter,
		onup,
		oncontextmenu,
		marked,
		onmark,
		onframe
	}: Props = $props();

	const ease = cubicBezier(...tokens.motion.resize.easing);

	/** The stage measured with fractions and where the canvas goes (fix-crisp-map-edges, D1). */
	let box = $state<CanvasBox>(EMPTY_BOX);
	const width = $derived(box.width);
	const height = $derived(box.height);
	let canvas = $state<HTMLCanvasElement>();
	let stage = $state<HTMLDivElement>();
	/** Canvas, buttons and tooltip, on a physical pixel: what the layout's coordinates are from. */
	let frameEl = $state<HTMLDivElement>();
	let measure = () => {};
	let hovered = $state<{ index: number; x: number; y: number } | undefined>();
	let fontsReady = $state(false);

	/** Where the blocks end up: buttons, hit testing and the tooltip use it, never the tween. */
	const rects = $derived(layoutTreemap(view, width, height, METRICS));
	const drawn = $derived(rects.map((r) => r.drawn));
	/** The selected block if it is drawn; otherwise the focus gets the Tab and there is no ring. */
	const shownSelection = $derived(
		selected !== undefined && rects[selected]?.drawn ? selected : undefined
	);
	const active = $derived(shownSelection ?? 0);
	const markedKeys = $derived(new Set([...(marked ?? [])].map((i) => rects[i]?.key)));

	/** When the keyboard last opened a menu: the browser may follow with its own `contextmenu`. */
	let keyboardMenuAt = Number.NEGATIVE_INFINITY;

	function menuFromKeyboard(event: KeyboardEvent, index: number) {
		event.preventDefault();
		keyboardMenuAt = performance.now();
		hovered = undefined;
		const button = event.currentTarget as HTMLElement;
		const r = rects[index];
		const origin = frameEl?.getBoundingClientRect();
		const left = origin ? origin.left + r.x : button.getBoundingClientRect().left;
		const bottom = origin ? origin.top + r.y + r.h : button.getBoundingClientRect().bottom;
		oncontextmenu?.(index, left, bottom, button);
	}

	function menuFromPointer(event: MouseEvent, index: number) {
		event.preventDefault();
		event.stopPropagation();
		if (performance.now() - keyboardMenuAt < 500) return;
		hovered = undefined;
		oncontextmenu?.(index, event.clientX, event.clientY, event.currentTarget as HTMLElement);
	}

	// What is on screen: the target view's rectangles, or a frame of the animation towards them.
	let shown: { view: View; rects: Rect[] } | undefined;
	let frame: Rect[] = [];
	let raf = 0;
	let animating = false;
	let ctx: CanvasRenderingContext2D | null = null;
	let measurer: Measurer | undefined;

	function draw() {
		measure();
		if (!canvas || width <= 0 || height <= 0) return;
		const { dpr, pixelWidth: w, pixelHeight: h } = box;
		if (canvas.width !== w || canvas.height !== h) {
			canvas.width = w;
			canvas.height = h;
		}
		ctx ??= canvas.getContext('2d');
		if (!ctx) return;
		measurer ??= new Measurer(ctx);
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		const started = performance.now();
		drawTreemap(
			ctx,
			frame,
			width,
			height,
			texts,
			{
				palette: palette(),
				selected: shownSelection === undefined ? undefined : rects[shownSelection].key,
				hovered: hovered && rects[hovered.index]?.key,
				canGoUp,
				marked: markedKeys,
				dpr
			},
			METRICS,
			measurer
		);
		onframe?.(performance.now() - started);
	}

	function show(next: View, nextRects: Rect[]) {
		cancelAnimationFrame(raf);
		const prev = shown;
		shown = { view: next, rects: nextRects };
		const duration = resizeDuration();
		if (!prev || prev.view === next || duration <= 0 || prev.rects.length === 0) {
			animating = false;
			frame = nextRects;
			draw();
			return;
		}
		const tr = transition(prev.rects, nextRects);
		const start = performance.now();
		animating = true;
		const step = (now: number) => {
			const t = Math.min((now - start) / duration, 1);
			frame = t < 1 ? frameAt(tr, ease(t)) : nextRects;
			draw();
			if (t < 1) raf = requestAnimationFrame(step);
			else animating = false;
		};
		raf = requestAnimationFrame(step);
	}

	// A new view: animate towards it; keep the keyboard focus inside the treemap if it was there.
	$effect(() => {
		const next = view;
		untrack(() => {
			if (width <= 0 || height <= 0) return;
			const hadFocus = !!stage && stage.contains(document.activeElement);
			hovered = undefined;
			show(next, rects);
			if (hadFocus) tick().then(() => focusButton(active));
		});
	});

	// Anything else that changes the picture: redraw unless the animation is already doing it. A
	// new size lays the same view out again, without animating.
	$effect(() => {
		// The theme too (add-light-theme, D7): the same view in the colours of the other palette.
		void [
			rects,
			box.dpr,
			box.pixelWidth,
			box.pixelHeight,
			selected,
			hovered,
			canGoUp,
			texts,
			fontsReady,
			canvas,
			markedKeys,
			theme.current
		];
		untrack(() => {
			if (animating) return;
			// A new view is the other effect's: it animates from what is shown now.
			if (!shown) shown = { view, rects };
			else if (shown.view !== view) return;
			else shown.rects = rects;
			frame = rects;
			draw();
		});
	});

	// The stage's size, its place on the physical pixels and the pixel ratio (D1).
	$effect(() => {
		if (!stage || !canvas) return;
		const watch = watchBox(stage, canvas, (next) => (box = next));
		measure = watch.measure;
		return () => {
			measure = () => {};
			watch.stop();
		};
	});

	$effect(() => {
		document.fonts?.ready.then(() => {
			measurer = undefined;
			fontsReady = true;
		});
		return () => cancelAnimationFrame(raf);
	});

	function focusButton(index: number) {
		stage?.querySelector<HTMLButtonElement>(`[data-index="${index}"]`)?.focus();
	}

	function activate(index: number) {
		hovered = undefined;
		const node = view.nodes[index];
		if (index === 0 || node.parent === null) {
			if (canGoUp) onup();
			else onselect(0);
		} else if (canEnter(view, index) && node.id !== null) {
			onenter(node.id);
		} else {
			onselect(index);
		}
	}

	function onkeydown(event: KeyboardEvent, index: number) {
		if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
			menuFromKeyboard(event, index);
			return;
		}
		const action = treemapKeyAction(view, drawn, index, event.key, event.metaKey);
		if (!action) return;
		event.preventDefault();
		hovered = undefined;
		if (action.type === 'select') {
			onselect(action.index);
			tick().then(() => focusButton(action.index));
		} else if (action.type === 'enter') {
			onenter(action.id);
		} else if (action.type === 'mark') {
			onmark?.(action.index);
		} else {
			onup();
		}
	}

	function onpointermove(event: PointerEvent) {
		if (!frameEl) return;
		const origin = frameEl.getBoundingClientRect();
		const x = event.clientX - origin.left;
		const y = event.clientY - origin.top;
		const hit = hitAt(rects, METRICS, x, y);
		hovered =
			hit?.type === 'block' ? { index: hit.index, x, y } : hit ? { index: 0, x, y } : undefined;
	}

	const tip = $derived(
		tooltips && hovered && rects[hovered.index]?.drawn ? tooltip(hovered.index) : undefined
	);
	/** The focus's button covers only its header; its gap only selects it. */
	const header = METRICS.header;
</script>

<svelte:window onkeydown={(event) => event.key === 'Escape' && (hovered = undefined)} />

<div
	class="treemap"
	role="group"
	aria-label={label}
	{onpointermove}
	onpointerleave={() => (hovered = undefined)}
>
	<div class="stage" bind:this={stage}>
		<div
			class="frame"
			bind:this={frameEl}
			style:transform={`translate(${box.left}px, ${box.top}px)`}
			style:width={`${width}px`}
			style:height={`${height}px`}
		>
			<canvas
				bind:this={canvas}
				aria-hidden="true"
				style:width={`${box.cssWidth}px`}
				style:height={`${box.cssHeight}px`}
			></canvas>
			<div class="layer">
				{#if rects[0]?.drawn}
					<!-- The focus's gap: selects it without going up (D5). Not a Tab stop: the keyboard
				     reaches the focus through its header's button. -->
					<div
						class="gap"
						aria-hidden="true"
						data-testid="treemap-gap"
						style:top={`${header}px`}
						onclick={() => {
							hovered = undefined;
							onselect(0);
						}}
						oncontextmenu={(event) => menuFromPointer(event, 0)}
					></div>
				{/if}
				{#each rects as r (r.key)}
					{#if r.drawn}
						<button
							type="button"
							class="block"
							data-index={r.index}
							data-key={r.key}
							tabindex={r.index === active ? 0 : -1}
							aria-current={shownSelection !== undefined && r.index === active ? 'true' : undefined}
							aria-label={blockLabel(r.index)}
							style:left={`${r.x}px`}
							style:top={`${r.y}px`}
							style:width={`${r.w}px`}
							style:height={`${r.index === 0 ? Math.min(header, r.h) : r.h}px`}
							onclick={() => activate(r.index)}
							onkeydown={(event) => onkeydown(event, r.index)}
							oncontextmenu={(event) => menuFromPointer(event, r.index)}
						></button>
					{/if}
				{/each}
			</div>
			{#if tip && hovered}
				{@const b = rects[hovered.index]}
				{@const bottom = hovered.index === 0 ? b.y + Math.min(header, b.h) : b.y + b.h}
				<Tooltip
					data-testid="treemap-tooltip"
					name={tip.name}
					size={tip.size}
					path={tip.path}
					anchor={{ left: b.x, top: b.y, right: b.x + b.w, bottom }}
					pointer={{ x: hovered.x, y: hovered.y }}
					bounds={{ width, height }}
				/>
			{/if}
		</div>
	</div>
	<p class="visually-hidden" aria-live="polite" data-testid="treemap-announcer">{announcement}</p>
</div>

<style>
	.treemap {
		display: flex;
		flex: 1 1 auto;
		flex-direction: column;
		min-height: var(--bz-treemap-min-height);
		box-sizing: border-box;
		padding: var(--bz-treemap-pad);
		border-radius: var(--bz-radius-12);
		background: var(--bz-bg-sunken);
	}

	.stage {
		position: relative;
		flex: 1 1 auto;
		min-height: 0;
	}

	.frame {
		/* Moved onto a physical pixel with a transform: `left` / `top` are rounded to 1/64 px,
		   which at 150 % puts the canvas between two physical pixels (fix-crisp-map-edges, D1). */
		position: absolute;
		top: 0;
		left: 0;
	}

	canvas {
		position: absolute;
		top: 0;
		left: 0;
		display: block;
	}

	.layer {
		position: absolute;
		inset: 0;
	}

	.gap {
		position: absolute;
		right: 0;
		bottom: 0;
		left: 0;
	}

	.block {
		position: absolute;
		margin: 0;
		padding: 0;
		border: none;
		border-radius: var(--bz-treemap-radius);
		background: transparent;
		cursor: pointer;
	}

	.block:focus-visible {
		outline: var(--bz-stroke-2) solid var(--bz-focus-ring);
		outline-offset: calc(var(--bz-stroke-2) * -1);
	}

	.visually-hidden {
		position: absolute;
		width: var(--bz-stroke-1);
		height: var(--bz-stroke-1);
		margin: 0;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
