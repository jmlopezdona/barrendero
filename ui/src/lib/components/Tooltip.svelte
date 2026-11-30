<!--
  Tooltip (add-icicle-explorer, D3): name, size and path of a block, below the block under the
  pointer and mirrored when it does not fit; next to the pointer when the block leaves no room
  (`placeTooltip`). Positioned in the coordinates of
  its closest positioned ancestor, which gives `bounds`. Never takes the pointer: it must not
  steal hover or clicks from what is under it.
-->
<script lang="ts">
	import { truncateMiddle } from '#lib/format/path.ts';
	import { tokens } from '#lib/design/tokens.ts';
	import { placeTooltip, type Point, type Rect, type Size } from './tooltip.ts';

	type Props = {
		name: string;
		/** Already formatted («12,1 GB»). */
		size: string;
		/** Full path; it is cut in the middle to `maxPathChars`. */
		path: string;
		/** The block under the pointer. */
		anchor: Rect;
		/** The pointer, in the same coordinates as `anchor` and `bounds`. */
		pointer: Point;
		bounds: Size;
		maxPathChars?: number;
		[key: `data-${string}`]: unknown;
	};

	let { name, size, path, anchor, pointer, bounds, maxPathChars = 44, ...rest }: Props = $props();

	let width = $state(0);
	let height = $state(0);
	const place = $derived(
		placeTooltip(anchor, pointer, { width, height }, bounds, tokens.space['6'])
	);
</script>

<div
	class="tooltip"
	role="tooltip"
	bind:clientWidth={width}
	bind:clientHeight={height}
	style:left={`${place.x}px`}
	style:top={`${place.y}px`}
	data-side-x={place.side.x}
	data-side-y={place.side.y}
	{...rest}
>
	<span class="line">
		<span class="name">{name}</span>
		<span class="size bz-mono">{size}</span>
	</span>
	<span class="path bz-mono" title={path}>{truncateMiddle(path, maxPathChars)}</span>
</div>

<style>
	.tooltip {
		position: absolute;
		z-index: 5;
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-4);
		box-sizing: border-box;
		max-width: var(--bz-tooltip-max);
		padding: var(--bz-space-10) var(--bz-space-12);
		border: var(--bz-stroke-1) solid var(--bz-border-strong);
		border-radius: var(--bz-radius-10);
		background: var(--bz-bg-raised);
		box-shadow: var(--bz-shadow-menu);
		pointer-events: none;
	}

	.line {
		display: flex;
		justify-content: space-between;
		gap: var(--bz-space-16);
		font-size: var(--bz-type-size-14);
		font-weight: var(--bz-type-weight-semibold);
		color: var(--bz-text-primary);
	}

	.name {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.size {
		flex: none;
		font-size: var(--bz-type-size-13);
		font-weight: var(--bz-type-weight-medium);
	}

	.path {
		font-size: var(--bz-type-size-12);
		color: var(--bz-text-secondary);
		white-space: nowrap;
		overflow: hidden;
	}
</style>
