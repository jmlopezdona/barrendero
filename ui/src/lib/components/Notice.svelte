<!--
  List notice (add-scan-progress, D8): no surface of its own, for lists of notices inside a card
  («Avisos» in Analizando). `warning` with a triangle in `accent`, `info` with an «i» in
  `text.secondary`; title, text and an optional action that looks like a link.
  add-permissions-onboarding: `extra`, an action of its own (a dense `Button`, e.g. «Abrir Ajustes
  del Sistema») in one row before the link.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import Info from '@lucide/svelte/icons/info';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import Icon from './Icon.svelte';

	type Props = {
		variant?: 'warning' | 'info';
		title: string;
		children?: Snippet;
		actionLabel?: string;
		onaction?: () => void;
		/** A second action, before the link, in the same row. */
		extra?: Snippet;
		[key: `data-${string}`]: unknown;
	};

	let {
		variant = 'warning',
		title,
		children,
		actionLabel,
		onaction,
		extra,
		...rest
	}: Props = $props();
</script>

<div class="notice" data-variant={variant} {...rest}>
	<span class="icon"><Icon icon={variant === 'warning' ? TriangleAlert : Info} size="18" /></span>
	<div class="text">
		<strong class="title">{title}</strong>
		{#if children}<span class="body">{@render children()}</span>{/if}
		{#if extra}
			<div class="actions">
				{@render extra()}
				{#if actionLabel}
					<button type="button" class="action" onclick={() => onaction?.()}>{actionLabel}</button>
				{/if}
			</div>
		{:else if actionLabel}
			<button type="button" class="action" onclick={() => onaction?.()}>{actionLabel}</button>
		{/if}
	</div>
</div>

<style>
	.notice {
		display: flex;
		gap: var(--bz-space-12);
	}

	.icon {
		display: inline-flex;
		flex: 0 0 auto;
		padding-top: var(--bz-space-2);
		color: var(--bz-text-secondary);
	}

	.notice[data-variant='warning'] .icon {
		color: var(--bz-accent);
	}

	.text {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--bz-space-4);
		min-width: 0;
	}

	.title {
		font-size: var(--bz-type-size-14);
		font-weight: var(--bz-type-weight-semibold);
		color: var(--bz-text-primary);
	}

	.body {
		font-size: var(--bz-type-size-13);
		line-height: var(--bz-type-line-height-snug);
		color: var(--bz-text-secondary);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--bz-space-8) var(--bz-space-16);
		margin-top: var(--bz-space-4);
	}

	.action {
		padding: 0;
		border: none;
		background: none;
		font: inherit;
		font-size: var(--bz-type-size-13);
		font-weight: var(--bz-type-weight-medium);
		color: var(--bz-accent);
		text-decoration: underline;
		cursor: pointer;
	}

	.action:hover {
		color: var(--bz-accent-hover);
	}
</style>
