<!--
  Loading placeholder (add-drive-listing): the shape of what it stands for, with a soft shine that
  stops with reduced motion. Hidden from screen readers; the region that contains it says it is
  loading (`aria-busy`). `card` follows the drive card of mesa 01.1; `row` is a list row;
  `suggestion` is a suggestion card of mesa 04.1 (add-suggestions-screen).
-->
<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';

	type Props = HTMLAttributes<HTMLDivElement> & {
		variant?: 'card' | 'row' | 'suggestion';
	};

	let { variant = 'card', ...rest }: Props = $props();
</script>

<div {...rest} class="skeleton" data-variant={variant} aria-hidden="true">
	{#if variant === 'card'}
		<div class="head">
			<div class="block tile"></div>
			<div class="lines">
				<div class="block line title"></div>
				<div class="block line short"></div>
			</div>
		</div>
		<div class="stats">
			<div class="between">
				<div class="block figure"></div>
				<div class="block line mid"></div>
			</div>
			<div class="block bar"></div>
			<div class="between">
				<div class="block line mid"></div>
				<div class="block line quarter"></div>
			</div>
		</div>
		<div class="block button"></div>
	{:else if variant === 'suggestion'}
		<div class="block check"></div>
		<div class="lines">
			<div class="block line title"></div>
			<div class="block line short"></div>
			<div class="block line long"></div>
		</div>
		<div class="block line size"></div>
	{:else}
		<div class="block dot"></div>
		<div class="block line row-name"></div>
		<div class="block line quarter"></div>
	{/if}
</div>

<style>
	.skeleton {
		display: flex;
	}

	.skeleton[data-variant='card'] {
		flex-direction: column;
		gap: var(--bz-space-18);
		padding: var(--bz-space-22);
		border-radius: var(--bz-radius-14);
		background: var(--bz-bg-surface);
		border: var(--bz-stroke-1) solid var(--bz-border);
	}

	.skeleton[data-variant='row'] {
		align-items: center;
		gap: var(--bz-space-12);
		min-height: var(--bz-target-min);
		padding: 0 var(--bz-space-12);
	}

	.skeleton[data-variant='suggestion'] {
		align-items: flex-start;
		gap: var(--bz-space-14);
		padding: var(--bz-space-16) var(--bz-space-18);
		border-radius: var(--bz-radius-12);
		background: var(--bz-bg-surface);
		border: var(--bz-stroke-1) solid var(--bz-border);
	}

	.block {
		flex: none;
		border-radius: var(--bz-radius-4);
		background-color: var(--bz-bg-raised);
		background-image: linear-gradient(
			90deg,
			var(--bz-bg-raised) 0,
			var(--bz-bg-menu-hover) 50%,
			var(--bz-bg-raised) 100%
		);
		background-size: 200% 100%;
		animation: shine var(--bz-motion-shimmer-duration) linear infinite;
	}

	.head {
		display: flex;
		align-items: center;
		gap: var(--bz-space-14);
	}

	.lines {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: var(--bz-space-8);
	}

	.stats {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-10);
	}

	.between {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.tile {
		width: var(--bz-tile-md);
		height: var(--bz-tile-md);
		border-radius: var(--bz-radius-10);
	}

	.line {
		height: var(--bz-space-10);
	}

	.title {
		width: 55%;
		height: var(--bz-space-14);
	}

	.short {
		width: 40%;
	}

	.mid {
		width: 30%;
	}

	.quarter {
		width: 20%;
	}

	.long {
		width: 70%;
	}

	.check {
		width: var(--bz-control-check);
		height: var(--bz-control-check);
	}

	.size {
		width: var(--bz-space-56);
		height: var(--bz-space-16);
	}

	.figure {
		width: var(--bz-space-56);
		height: var(--bz-space-24);
	}

	.bar {
		height: var(--bz-bar-sm);
		border-radius: var(--bz-radius-6);
	}

	.button {
		height: var(--bz-target-min);
		border-radius: var(--bz-radius-10);
	}

	.dot {
		width: var(--bz-space-12);
		height: var(--bz-space-12);
		border-radius: var(--bz-radius-full);
	}

	.row-name {
		flex: 1;
	}

	@keyframes shine {
		from {
			background-position: 100% 0;
		}
		to {
			background-position: -100% 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.block {
			background-image: none;
			animation: none;
		}
	}
</style>
