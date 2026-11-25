<!--
  Determinate progress bar with a looping shine (add-base-components, D4), as in the «Analizando»
  screen. The shine and the width animation are off with reduced motion.
-->
<script lang="ts">
	type Props = {
		/** Percentage, 0–100; clamped. */
		value: number;
		/** Accessible name, e.g. «Progreso del análisis». */
		label: string;
		/** Stopped (e.g. while cancelling): grey fill and no shine (add-scan-progress). */
		paused?: boolean;
	};

	let { value, label, paused = false }: Props = $props();

	const clamped = $derived(Number.isFinite(value) ? Math.min(Math.max(value, 0), 100) : 0);
</script>

<div
	class="track"
	role="progressbar"
	aria-label={label}
	aria-valuenow={Math.round(clamped)}
	aria-valuemin={0}
	aria-valuemax={100}
>
	<div class="fill" class:paused style:width={`${clamped}%`}></div>
</div>

<style>
	.track {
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

	@media (prefers-reduced-motion: reduce) {
		.fill {
			background-image: none;
			animation: none;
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
