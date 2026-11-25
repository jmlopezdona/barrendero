<!--
  Inline notice (add-base-components): `warning` (permissions) on the accent surface, `info` on
  a neutral surface. Icon, title, text and an optional action (a Button with tone="accent").
-->
<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import Info from '@lucide/svelte/icons/info';
	import Lock from '@lucide/svelte/icons/lock';
	import Icon from './Icon.svelte';

	type Props = {
		variant?: 'warning' | 'info';
		title: string;
		/** Defaults to a lock (warning) or an «i» (info). */
		icon?: Component<{ size?: number; strokeWidth?: number; class?: string }>;
		children?: Snippet;
		action?: Snippet;
	};

	let { variant = 'warning', title, icon, children, action }: Props = $props();
	const id = $props.id();
</script>

<section class="banner" data-variant={variant} aria-labelledby={`${id}-title`}>
	<span class="icon"><Icon icon={icon ?? (variant === 'warning' ? Lock : Info)} size="22" /></span>
	<div class="text">
		<strong id={`${id}-title`} class="title">{title}</strong>
		{#if children}<span class="body">{@render children()}</span>{/if}
	</div>
	{#if action}<div class="action">{@render action()}</div>{/if}
</section>

<style>
	.banner {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--bz-space-16) var(--bz-space-24);
		padding: var(--bz-space-18) var(--bz-space-20);
		border-radius: var(--bz-radius-12);
		background: var(--bz-bg-surface);
		border: var(--bz-stroke-1) solid var(--bz-border);
	}

	.banner[data-variant='warning'] {
		background: var(--bz-accent-surface);
		border-color: var(--bz-accent-border);
	}

	.icon {
		display: inline-flex;
		color: var(--bz-text-body);
	}

	.banner[data-variant='warning'] .icon {
		color: var(--bz-accent);
	}

	.text {
		flex: 999 1 calc(var(--bz-space-40) * 9);
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-4);
	}

	.title {
		font-size: var(--bz-type-size-15);
		font-weight: var(--bz-type-weight-semibold);
		color: var(--bz-text-primary);
	}

	.body {
		font-size: var(--bz-type-size-14);
		color: var(--bz-text-secondary);
	}

	.banner[data-variant='warning'] .title {
		color: var(--bz-accent-text);
	}

	.banner[data-variant='warning'] .body {
		color: var(--bz-accent-text-muted);
	}

	.action {
		display: flex;
		gap: var(--bz-space-8);
	}
</style>
