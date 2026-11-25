<!--
  Size row (add-scan-progress, D8): a label in the monospace font (cut with an ellipsis), an
  already formatted size and a thin bar whose length is `fraction` (0–1). The bar colour is the
  name of a token (`usage.used` now; `kind.*` from add-icicle-explorer on), so the component
  never changes for it. The length change is animated with `motion.resize`.
-->
<script lang="ts">
	type Props = {
		label: string;
		/** Shown as a tooltip when the label is a shortened form (e.g. `~/…`). */
		fullLabel?: string;
		size: string;
		/** Bar length, 0–1; clamped. */
		fraction: number;
		/** Token of the bar colour, e.g. `usage.used` or `kind.cache`. */
		color?: string;
		[key: `data-${string}`]: unknown;
	};

	let { label, fullLabel, size, fraction, color = 'usage.used', ...rest }: Props = $props();

	const width = $derived(Number.isFinite(fraction) ? Math.min(Math.max(fraction, 0), 1) * 100 : 0);
	/** `usage.used` → `--bz-usage-used`; `accent.default` → `--bz-accent`. */
	const fill = $derived(`var(--bz-${color.replace(/\.default$/, '').replaceAll('.', '-')})`);
</script>

<div class="row" {...rest}>
	<div class="line">
		<span class="label bz-mono" title={fullLabel ?? label}>{label}</span>
		<span class="size bz-mono">{size}</span>
	</div>
	<div class="track" aria-hidden="true">
		<div class="fill" style:width={`${width}%`} style:background={fill}></div>
	</div>
</div>

<style>
	.row {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-6);
		min-width: 0;
	}

	.line {
		display: flex;
		justify-content: space-between;
		gap: var(--bz-space-12);
		font-size: var(--bz-type-size-14);
	}

	.label {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--bz-text-body);
	}

	.size {
		flex: 0 0 auto;
		font-weight: var(--bz-type-weight-medium);
		color: var(--bz-text-primary);
	}

	.track {
		height: var(--bz-bar-xs);
		border-radius: var(--bz-radius-4);
		background: var(--bz-border);
	}

	.fill {
		height: 100%;
		border-radius: var(--bz-radius-4);
		transition: width var(--bz-motion-resize-duration) var(--bz-motion-resize-easing);
	}
</style>
