<!--
  Status badge (add-base-components): «Seguro», «Revisar» and neutral ones («Protegida», «Fichero»,
  «IA»). Always text, never colour alone; an optional icon goes before it.
-->
<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import Icon from './Icon.svelte';

	type Props = {
		variant?: 'safe' | 'review' | 'neutral';
		/** `small` is the compact badge used next to menu items («IA»). */
		size?: 'default' | 'small';
		icon?: Component<{ size?: number; strokeWidth?: number; class?: string }>;
		children: Snippet;
	};

	let { variant = 'neutral', size = 'default', icon, children }: Props = $props();
</script>

<span class="badge" data-variant={variant} data-size={size}>
	{#if icon}<Icon {icon} size="11" />{/if}
	{@render children()}
</span>

<style>
	.badge {
		display: inline-flex;
		align-items: center;
		gap: var(--bz-space-4);
		padding: var(--bz-space-3) var(--bz-space-8);
		border-radius: var(--bz-radius-full);
		font-size: var(--bz-type-size-12);
		font-weight: var(--bz-type-weight-semibold);
		line-height: var(--bz-type-line-height-tight);
		white-space: nowrap;
		background: var(--bz-badge-neutral-surface);
		color: var(--bz-badge-neutral-text);
	}

	.badge[data-size='small'] {
		padding: var(--bz-space-2) var(--bz-space-6);
		font-size: var(--bz-type-size-11);
	}

	.badge[data-variant='safe'] {
		background: var(--bz-badge-safe-surface);
		color: var(--bz-badge-safe-text);
	}

	.badge[data-variant='review'] {
		background: var(--bz-badge-review-surface);
		color: var(--bz-badge-review-text);
	}
</style>
