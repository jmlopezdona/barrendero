<!--
  Drive usage bar (add-base-components, D4). `simple`: one fill that turns to the warning colour
  above 85 %. `stacked`: used → in the Trash → marked → free, with the striped segments of RF-DEL-9.
  Width changes animate with motion.resize (0 ms with reduced motion). `label` is the accessible
  summary, already formatted by the screen (e.g. «776 GB usados, 212 GB libres»).
-->
<script lang="ts">
	import { usageSegments } from './usage.ts';

	type Props = {
		mode?: 'simple' | 'stacked';
		total: number;
		used: number;
		trash?: number;
		marked?: number;
		label: string;
	};

	let { mode = 'simple', total, used, trash = 0, marked = 0, label }: Props = $props();

	const segments = $derived(
		mode === 'simple'
			? usageSegments({ total, used })
			: usageSegments({ total, used, trash, marked })
	);
	const pct = (n: number) => `${n}%`;
</script>

<div class="bar" data-mode={mode} role="img" aria-label={label}>
	{#if mode === 'simple'}
		<div
			class="segment fill"
			class:warning={segments.isWarning}
			data-segment="used"
			style:width={pct(segments.used)}
		></div>
	{:else}
		<div class="segment used" data-segment="used" style:width={pct(segments.used)}></div>
		<div class="segment trash" data-segment="trash" style:width={pct(segments.trash)}></div>
		<div class="segment marked" data-segment="marked" style:width={pct(segments.marked)}></div>
	{/if}
</div>

<style>
	.bar {
		display: flex;
		overflow: hidden;
		height: var(--bz-bar-sm);
		border-radius: var(--bz-radius-6);
		background: var(--bz-border);
	}

	.bar[data-mode='stacked'] {
		height: var(--bz-bar-md);
		border-radius: var(--bz-radius-8);
		background: var(--bz-usage-free);
	}

	.segment {
		flex: none;
		height: 100%;
		transition: width var(--bz-motion-resize-duration) var(--bz-motion-resize-easing);
	}

	.fill {
		border-radius: var(--bz-radius-6);
		background: var(--bz-usage-used);
	}

	.fill.warning {
		background: var(--bz-usage-warning-fill);
	}

	.used {
		background: var(--bz-usage-used);
	}

	.trash {
		background: repeating-linear-gradient(
			135deg,
			var(--bz-usage-trash) 0 var(--bz-space-3),
			var(--bz-usage-trash-stripe) var(--bz-space-3) var(--bz-space-6)
		);
	}

	.marked {
		background: repeating-linear-gradient(
			135deg,
			var(--bz-usage-marked) 0 var(--bz-space-6),
			var(--bz-usage-marked-stripe) var(--bz-space-6) var(--bz-space-12)
		);
	}
</style>
