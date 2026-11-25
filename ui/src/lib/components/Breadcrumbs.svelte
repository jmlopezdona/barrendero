<!--
  Navigation path (add-base-components, RF-EXP-2): each level is a button, separators are hidden
  from screen readers and the last level is the current one (`aria-current="page"`).
-->
<script lang="ts" generics="T extends string">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Icon from './Icon.svelte';

	type Item = { id: T; label: string };

	type Props = {
		items: Item[];
		/** Accessible name of the navigation region («Ruta»), in the active language. */
		label: string;
		onselect?: (id: T) => void;
	};

	let { items, label, onselect }: Props = $props();
</script>

<nav aria-label={label}>
	<ol class="path">
		{#each items as item, i (item.id)}
			{@const current = i === items.length - 1}
			<li class="level">
				{#if i > 0}<span class="separator"><Icon icon={ChevronRight} size="14" /></span>{/if}
				<button
					type="button"
					class="crumb"
					aria-current={current ? 'page' : undefined}
					title={item.label}
					onclick={() => !current && onselect?.(item.id)}
				>
					{item.label}
				</button>
			</li>
		{/each}
	</ol>
</nav>

<style>
	.path {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--bz-space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.level {
		display: flex;
		align-items: center;
		gap: var(--bz-space-4);
	}

	.separator {
		display: inline-flex;
		color: var(--bz-text-disabled);
	}

	.crumb {
		max-width: var(--bz-crumb-max);
		min-height: var(--bz-target-dense);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		padding: 0 var(--bz-space-10);
		border: none;
		border-radius: var(--bz-radius-8);
		background: transparent;
		color: var(--bz-text-secondary);
		font-family: var(--bz-type-family-sans);
		font-size: var(--bz-type-size-14);
		font-weight: var(--bz-type-weight-medium);
		cursor: pointer;
		transition-property: background-color, color;
		transition-duration: var(--bz-motion-fast-duration);
	}

	.crumb:hover:not([aria-current]) {
		background: var(--bz-bg-row-hover);
		color: var(--bz-text-primary);
	}

	.crumb[aria-current='page'] {
		background: var(--bz-bg-raised);
		color: var(--bz-text-primary);
		font-weight: var(--bz-type-weight-semibold);
		cursor: default;
	}
</style>
