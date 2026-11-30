<!--
  Icicle (add-icicle-explorer, D4; 02-arquitectura §6): the view drawn on a Canvas 2D, animated
  between views, with an accessible layer of buttons on top (one per block, a single Tab stop and
  the arrow keys of keys.ts) and a tooltip under the block the pointer is on. No IPC and no texts
  of its own: the screen gives the view, the selection, the texts and the callbacks.
-->
<script lang="ts">
	import { tick, untrack } from 'svelte';
	import Tooltip from '#lib/components/Tooltip.svelte';
	import { resizeDuration, tokens } from '#lib/design/tokens.ts';
	import type { NodeId, View } from '#lib/ipc/types.ts';
	import { palette, theme } from '#lib/design/theme.svelte.ts';
	import { drawIcicle, Measurer, type DrawTexts } from './draw.ts';
	import { blockAt, hitIndex } from './hit.ts';
	import { canEnter, keyAction } from './keys.ts';
	import { geosOf, icicleHeight, keysOf, toPx, type Geo, type Rows } from './layout.ts';
	import { cubicBezier, frameAt, transition } from './tween.ts';
	import { EMPTY_BOX, watchBox, type CanvasBox } from '../pixels.ts';

	type Tip = { name: string; size: string; path: string };

	type Props = {
		view: View;
		/**
		 * Index of the selected block in `view.nodes`; `undefined` when the selection has no block
		 * (a child too small for the icicle, selected in the panel's list): no ring, and the tab
		 * goes to the focus.
		 */
		selected: number | undefined;
		/** Rows shown: the depth the view was asked with (2–5). */
		depth: number;
		/** The focus is not the root: a click on the top row goes up. */
		canGoUp: boolean;
		texts: DrawTexts;
		/** Accessible name of the whole icicle. */
		label: string;
		/** Accessible name of a block. */
		blockLabel: (index: number) => string;
		tooltip: (index: number) => Tip;
		/** Said by the screen reader when it changes («Mostrando Users»). */
		announcement: string;
		onselect: (index: number) => void;
		onenter: (id: NodeId) => void;
		onup: () => void;
		/**
		 * Asks for the context menu of a block (add-folder-panel, D7): right click at the pointer,
		 * or Mayús+F10 / the menu key at the bottom-left corner of the block. `x` and `y` are in
		 * viewport coordinates; `origin` is the block's button, to give the focus back.
		 */
		oncontextmenu?: (index: number, x: number, y: number, origin: HTMLElement) => void;
		/** Indices of the blocks marked for deletion or inside a marked folder (striped). */
		marked?: ReadonlySet<number>;
		/** Espacio on a block (add-deletion-cart): mark or unmark it. */
		onmark?: (index: number) => void;
		/** Time spent drawing each frame, in ms (RNF-2 measurement). */
		onframe?: (ms: number) => void;
	};

	let {
		view,
		selected,
		depth,
		canGoUp,
		texts,
		label,
		blockLabel,
		tooltip,
		announcement,
		onselect,
		onenter,
		onup,
		oncontextmenu,
		marked,
		onmark,
		onframe
	}: Props = $props();

	/** When the keyboard last opened a menu: the browser may follow with its own `contextmenu`. */
	let keyboardMenuAt = Number.NEGATIVE_INFINITY;

	function menuFromKeyboard(event: KeyboardEvent, index: number) {
		event.preventDefault();
		keyboardMenuAt = performance.now();
		hovered = undefined;
		const button = event.currentTarget as HTMLElement;
		const rect = button.getBoundingClientRect();
		oncontextmenu?.(index, rect.left, rect.bottom, button);
	}

	function menuFromPointer(event: MouseEvent, index: number) {
		event.preventDefault();
		if (performance.now() - keyboardMenuAt < 500) return;
		hovered = undefined;
		oncontextmenu?.(index, event.clientX, event.clientY, event.currentTarget as HTMLElement);
	}

	const ROWS: Rows = {
		heights: [
			tokens.icicle['row-0'],
			tokens.icicle['row-1'],
			tokens.icicle['row-2'],
			tokens.icicle['row-3'],
			tokens.icicle['row-4']
		],
		gap: tokens.icicle.gap
	};
	const LABEL_MIN = tokens.icicle['label-min'];
	const PAD_MIN = tokens.icicle['pad-min'];
	const ease = cubicBezier(...tokens.motion.resize.easing);

	/** The stage measured with fractions and where the canvas goes (fix-crisp-map-edges, D1). */
	let box = $state<CanvasBox>(EMPTY_BOX);
	const width = $derived(box.width);
	const height = $derived(icicleHeight(depth, ROWS));
	let canvas = $state<HTMLCanvasElement>();
	let stage = $state<HTMLDivElement>();
	/** Canvas, buttons and tooltip, on a physical pixel: what the layout's coordinates are from. */
	let frameEl = $state<HTMLDivElement>();
	let measure = () => {};
	let hovered = $state<{ index: number; x: number } | undefined>();
	let fontsReady = $state(false);

	/** Where the blocks end up: buttons, hit testing and the tooltip use it, never the tween. */
	const keys = $derived(keysOf(view));
	const blocks = $derived(toPx(geosOf(view), width, ROWS, LABEL_MIN, PAD_MIN));
	const hits = $derived(hitIndex(blocks));
	const active = $derived(Math.min(Math.max(selected ?? 0, 0), view.nodes.length - 1));
	/** Keys of the marked blocks: they stay right while the view animates towards the next one. */
	const markedKeys = $derived(new Set([...(marked ?? [])].map((i) => keys[i])));

	// What is on screen: the target view's blocks, or a frame of the animation towards it.
	let shown: View | undefined;
	let frame: Geo[] = [];
	let raf = 0;
	let animating = false;
	let ctx: CanvasRenderingContext2D | null = null;
	let measurer: Measurer | undefined;

	function draw() {
		measure();
		if (!canvas || width <= 0) return;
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
		drawIcicle(
			ctx,
			toPx(frame, width, ROWS, LABEL_MIN, PAD_MIN),
			width,
			height,
			texts,
			{
				palette: palette(),
				selected: selected === undefined ? undefined : keys[active],
				hovered: hovered && keys[hovered.index],
				canGoUp,
				marked: markedKeys,
				dpr
			},
			measurer
		);
		onframe?.(performance.now() - started);
	}

	function show(next: View) {
		cancelAnimationFrame(raf);
		const prev = shown;
		shown = next;
		const duration = resizeDuration();
		if (!prev || prev === next || duration <= 0) {
			animating = false;
			frame = geosOf(next);
			draw();
			return;
		}
		const tr = transition(prev, next);
		const start = performance.now();
		animating = true;
		const step = (now: number) => {
			const t = Math.min((now - start) / duration, 1);
			frame = t < 1 ? frameAt(tr, ease(t)) : geosOf(next);
			draw();
			if (t < 1) raf = requestAnimationFrame(step);
			else animating = false;
		};
		raf = requestAnimationFrame(step);
	}

	// A new view: animate towards it; keep the keyboard focus inside the icicle if it was there.
	$effect(() => {
		const next = view;
		untrack(() => {
			const hadFocus = !!stage && stage.contains(document.activeElement);
			hovered = undefined;
			show(next);
			if (hadFocus) tick().then(() => focusButton(active));
		});
	});

	// Anything else that changes the picture: redraw unless the animation is already doing it.
	$effect(() => {
		// The theme too (add-light-theme, D7): the same view in the colours of the other palette.
		void [
			box,
			height,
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
			if (!animating) {
				if (shown) frame = geosOf(shown);
				draw();
			}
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
		if (node.parent === null) {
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
		const action = keyAction(view, index, event.key, event.metaKey);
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
		const rect = frameEl.getBoundingClientRect();
		const x = event.clientX - rect.left;
		const hit = blockAt(hits, x, event.clientY - rect.top);
		hovered = hit ? { index: hit.index, x } : undefined;
	}

	const tip = $derived(hovered && blocks[hovered.index] ? tooltip(hovered.index) : undefined);
</script>

<svelte:window onkeydown={(event) => event.key === 'Escape' && (hovered = undefined)} />

<div
	class="icicle"
	role="group"
	aria-label={label}
	{onpointermove}
	onpointerleave={() => (hovered = undefined)}
>
	<div class="stage" bind:this={stage} style:height={`${height}px`}>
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
				{#each blocks as block (keys[block.index])}
					<button
						type="button"
						class="block"
						data-index={block.index}
						data-key={keys[block.index]}
						tabindex={block.index === active ? 0 : -1}
						aria-current={selected !== undefined && block.index === active ? 'true' : undefined}
						aria-label={blockLabel(block.index)}
						style:left={`${block.px}px`}
						style:top={`${block.py}px`}
						style:width={`${block.pw}px`}
						style:height={`${block.ph}px`}
						onclick={() => activate(block.index)}
						onkeydown={(event) => onkeydown(event, block.index)}
						oncontextmenu={(event) => menuFromPointer(event, block.index)}
					></button>
				{/each}
			</div>
			{#if tip && hovered}
				{@const b = blocks[hovered.index]}
				<Tooltip
					data-testid="icicle-tooltip"
					name={tip.name}
					size={tip.size}
					path={tip.path}
					anchor={{ left: b.px, top: b.py, right: b.px + b.pw, bottom: b.py + b.ph }}
					pointerX={hovered.x}
					bounds={{ width, height }}
				/>
			{/if}
		</div>
	</div>
	<p class="visually-hidden" aria-live="polite" data-testid="icicle-announcer">{announcement}</p>
</div>

<style>
	.icicle {
		padding: var(--bz-icicle-gap);
		border-radius: var(--bz-radius-12);
		background: var(--bz-bg-sunken);
	}

	.stage {
		position: relative;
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

	.block {
		position: absolute;
		margin: 0;
		padding: 0;
		border: none;
		border-radius: var(--bz-radius-6);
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
