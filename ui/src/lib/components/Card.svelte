<!--
  Container card (add-base-components): `surface` for panels, `accent` for the «Para borrar»
  panel and accent notices.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	type Props = HTMLAttributes<HTMLElement> & {
		variant?: 'surface' | 'accent';
		/** Semantic element; `article` for self-contained cards, `section` for named regions. */
		as?: 'div' | 'article' | 'section';
		children: Snippet;
	};

	let { variant = 'surface', as = 'div', children, ...rest }: Props = $props();
</script>

<svelte:element this={as} {...rest} class="card" data-variant={variant}>
	{@render children()}
</svelte:element>

<style>
	.card {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-14);
		padding: var(--bz-space-22);
		border-radius: var(--bz-radius-14);
		background: var(--bz-bg-surface);
		border: var(--bz-stroke-1) solid var(--bz-border);
	}

	.card[data-variant='accent'] {
		background: var(--bz-accent-surface);
		border-color: var(--bz-accent-border);
		color: var(--bz-accent-text);
	}
</style>
