<!--
  Determinate progress bar with a looping shine (add-base-components, D4), as in the «Analizando»
  screen. The shine and the width animation are off with reduced motion.

  `indeterminate` (add-folder-rescan): when there is no total to measure against (scanning a folder
  again, which may have shrunk or grown), a segment slides along the track and no value is
  announced. With reduced motion it stays still, as in docs/design-hifi/03.84.
-->
<script lang="ts">
	type Props = {
		/** Percentage, 0–100; clamped. Ignored when `indeterminate`. */
		value?: number;
		/** Accessible name, e.g. «Progreso del análisis». */
		label: string;
		/** Stopped (e.g. while cancelling): grey fill and no shine (add-scan-progress). */
		paused?: boolean;
		/** No total to measure against: a sliding segment, without `aria-valuenow`. */
		indeterminate?: boolean;
	};

	let { value = 0, label, paused = false, indeterminate = false }: Props = $props();

	const clamped = $derived(Number.isFinite(value) ? Math.min(Math.max(value, 0), 100) : 0);
</script>

<div
	class="track"
	role="progressbar"
	aria-label={label}
	aria-valuenow={indeterminate ? undefined : Math.round(clamped)}
	aria-valuemin={indeterminate ? undefined : 0}
	aria-valuemax={indeterminate ? undefined : 100}
>
	{#if indeterminate}
		<div class="fill segment"></div>
	{:else}
		<div class="fill" class:paused style:width={`${clamped}%`}></div>
	{/if}
</div>

<style>
	.track {
		position: relative;
		height: var(--bz-bar-md);
		border-radius: var(--bz-radius-8);
		background: var(--bz-border);
		overflow: hidden;
	}

	.fill {
		--shine-width: calc(var(--bz-space-40) * 5);
		height: 100%;
		border-radius: var(--bz-radius-8);
		background-color: var(--bz-accent);
		background-image: linear-gradient(
			90deg,
			var(--bz-overlay-shine-clear) 0,
			var(--bz-overlay-shine) 50%,
			var(--bz-overlay-shine-clear) 100%
		);
		background-size: var(--shine-width) 100%;
		background-repeat: no-repeat;
		animation: shimmer var(--bz-motion-shimmer-duration) linear infinite;
		transition: width var(--bz-motion-resize-duration) var(--bz-motion-resize-easing);
	}

	.fill.paused {
		background-color: var(--bz-text-disabled);
		background-image: none;
		animation: none;
	}

	/* A third of the track slides from before its start to past its end. */
	.fill.segment {
		position: absolute;
		inset-block: 0;
		width: 34%;
		background-image: none;
		animation: slide var(--bz-motion-shimmer-duration) var(--bz-motion-resize-easing) infinite;
		transition: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.fill {
			background-image: none;
			animation: none;
		}

		.fill.segment {
			inset-inline-start: 22%;
		}
	}

	@keyframes slide {
		from {
			inset-inline-start: -34%;
		}
		to {
			inset-inline-start: 100%;
		}
	}

	@keyframes shimmer {
		from {
			background-position: calc(var(--shine-width) * -1) 0;
		}
		to {
			background-position: var(--shine-width) 0;
		}
	}
</style>
