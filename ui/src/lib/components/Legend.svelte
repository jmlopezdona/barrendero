<!--
  Legend (add-icicle-explorer, D3): one swatch per item, its colour the name of a token
  (`kind.cache`…), and optionally a last item with the file icon instead of a swatch
  («Fichero ≥ 1 GB»). The swatches are decorative: screen readers read the list by its name.
-->
<script lang="ts">
	import File from '@lucide/svelte/icons/file';
	import Icon from './Icon.svelte';

	type Item = {
		/** Token of the swatch colour, e.g. `kind.cache`. */
		color: string;
		label: string;
	};

	type Props = {
		items: Item[];
		/** Text of the file item; without it there is no file item. */
		fileLabel?: string;
		/** Accessible name of the list. */
		label: string;
		[key: `data-${string}`]: unknown;
	};

	let { items, fileLabel, label, ...rest }: Props = $props();

	/** `kind.cache` → `--bz-kind-cache`. */
	const fill = (color: string) =>
		`var(--bz-${color.replace(/\.default$/, '').replaceAll('.', '-')})`;
</script>

<ul class="legend" aria-label={label} {...rest}>
	{#each items as item (item.color)}
		<li class="item">
			<span class="swatch" aria-hidden="true" style:background={fill(item.color)}></span>
			{item.label}
		</li>
	{/each}
	{#if fileLabel}
		<li class="item">
			<Icon icon={File} size="12" />
			{fileLabel}
		</li>
	{/if}
</ul>

<style>
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: var(--bz-space-6) var(--bz-space-16);
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--bz-type-size-13);
		color: var(--bz-text-body);
	}

	.item {
		display: flex;
		align-items: center;
		gap: var(--bz-space-6);
	}

	.swatch {
		flex: none;
		width: var(--bz-space-10);
		height: var(--bz-space-10);
		border-radius: var(--bz-radius-3);
	}
</style>
