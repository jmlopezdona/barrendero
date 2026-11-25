<!--
  Highlighted figure (add-base-components): a label and an already formatted value in the
  monospace font with tabular figures, as in the «Analizando» screen.
-->
<script lang="ts">
	type Props = { label: string; value: string };

	let { label, value }: Props = $props();
</script>

<div class="tile">
	<span class="label">{label}</span>
	<span class="value bz-mono">{value}</span>
</div>

<style>
	.tile {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-6);
		min-width: calc(var(--bz-space-18) * 10);
		padding: var(--bz-space-16) var(--bz-space-20);
		border-radius: var(--bz-radius-12);
		background: var(--bz-bg-code);
		border: var(--bz-stroke-1) solid var(--bz-border);
	}

	.label {
		font-size: var(--bz-type-size-13);
		color: var(--bz-text-secondary);
	}

	.value {
		font-size: var(--bz-type-size-24);
		font-weight: var(--bz-type-weight-semibold);
		color: var(--bz-text-primary);
	}
</style>
