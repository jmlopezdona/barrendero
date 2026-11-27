<!--
  Splitter (add-resizable-panel, D4): a vertical divider that changes the width of the zone on one
  of its sides. It fills the box its parent gives it (the gap between the two zones), which is the
  area to drag; invisible at rest, an accent line on hover, while dragging and with the focus.

  Presentational: it receives the width (`value`) and its range, reports each change, the end of a
  change (`oncommit`, to remember it) and the request to go back to the automatic width
  (`onreset`: double click or Home); it neither stores nor works out widths.

  `edge` is the side of the divider the zone is on: `end` (a panel on the right) widens it when
  moving left. Keyboard (WAI-ARIA window splitter): ←/→ one step, with Shift a large step, End to
  the maximum, Home to the automatic width.
-->
<script lang="ts">
	import { tokens } from '#lib/design/tokens.ts';

	type Props = {
		/** Width of the zone it resizes, in px. */
		value: number;
		min: number;
		max: number;
		/** Side of the divider the zone is on. */
		edge?: 'start' | 'end';
		/** Accessible name. */
		label: string;
		step?: number;
		largeStep?: number;
		onchange?: (value: number) => void;
		/** The change is over (pointer released or a key): the moment to remember it. */
		oncommit?: (value: number) => void;
		/** Back to the automatic width (double click or Home). */
		onreset?: () => void;
	};

	let {
		value,
		min,
		max,
		edge = 'end',
		label,
		step = tokens.splitter.step,
		largeStep = tokens.splitter['step-large'],
		onchange,
		oncommit,
		onreset
	}: Props = $props();

	let drag: { pointer: number; x: number; from: number; last: number } | null = $state(null);

	const clamp = (v: number) => Math.round(Math.min(max, Math.max(min, v)));
	/** Moving the pointer or the arrow keys right by `dx` px makes the zone this much wider. */
	const grow = (dx: number) => (edge === 'end' ? -dx : dx);

	function change(next: number, commit: boolean) {
		const v = clamp(next);
		if (v !== value) onchange?.(v);
		if (commit) oncommit?.(v);
		return v;
	}

	function pointerdown(e: PointerEvent) {
		if (e.button !== 0) return;
		// No text selection while dragging, and the focus stays where it was.
		e.preventDefault();
		(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
		drag = { pointer: e.pointerId, x: e.clientX, from: value, last: value };
	}

	function pointermove(e: PointerEvent) {
		if (!drag || e.pointerId !== drag.pointer) return;
		drag.last = change(drag.from + grow(e.clientX - drag.x), false);
	}

	function pointerup(e: PointerEvent) {
		if (!drag || e.pointerId !== drag.pointer) return;
		const { last, from } = drag;
		drag = null;
		if (last !== from) oncommit?.(last);
	}

	function keydown(e: KeyboardEvent) {
		const amount = e.shiftKey ? largeStep : step;
		switch (e.key) {
			case 'ArrowLeft':
				change(value + grow(-amount), true);
				break;
			case 'ArrowRight':
				change(value + grow(amount), true);
				break;
			case 'End':
				change(max, true);
				break;
			case 'Home':
				onreset?.();
				break;
			default:
				return;
		}
		e.preventDefault();
		e.stopPropagation();
	}
</script>

<!-- A focusable separator is interactive (WAI-ARIA window splitter), which Svelte's checks do not
     know about. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
	class="splitter"
	class:dragging={drag !== null}
	role="separator"
	tabindex="0"
	aria-orientation="vertical"
	aria-label={label}
	aria-valuenow={Math.round(value)}
	aria-valuemin={Math.round(min)}
	aria-valuemax={Math.round(max)}
	data-testid="splitter"
	onpointerdown={pointerdown}
	onpointermove={pointermove}
	onpointerup={pointerup}
	onpointercancel={pointerup}
	onlostpointercapture={pointerup}
	ondblclick={() => onreset?.()}
	onkeydown={keydown}
>
	<span class="line" aria-hidden="true"></span>
</div>

<style>
	.splitter {
		display: flex;
		justify-content: center;
		box-sizing: border-box;
		width: 100%;
		height: 100%;
		cursor: col-resize;
		touch-action: none;
		user-select: none;
	}

	.splitter:focus-visible {
		outline: var(--bz-stroke-2) solid var(--bz-focus-ring);
		outline-offset: calc(var(--bz-stroke-2) * -1);
	}

	.line {
		width: var(--bz-splitter-line);
		border-radius: var(--bz-radius-full);
		background: transparent;
		transition: background-color var(--bz-motion-fast-duration);
	}

	.splitter:hover .line,
	.splitter:focus-visible .line,
	.dragging .line {
		background: var(--bz-accent);
	}
</style>
