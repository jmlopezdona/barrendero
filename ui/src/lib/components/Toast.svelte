<!--
  Toast (add-base-components): `success` on the light inverse surface, `error` on the danger
  surface. Success is announced politely (role="status"), errors as alerts (role="alert"); the
  focus never moves. Positioning, queueing and timing belong to the screen that shows it.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import Check from '@lucide/svelte/icons/check';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import Icon from './Icon.svelte';

	type Props = {
		variant?: 'success' | 'error';
		title: string;
		/** Secondary line, already formatted. */
		children?: Snippet;
		/** Buttons: use tone="inverse" on success and tone="danger" on error. */
		actions?: Snippet;
	};

	let { variant = 'success', title, children, actions }: Props = $props();
</script>

<div
	class="toast"
	data-variant={variant}
	class:with-actions={actions}
	role={variant === 'error' ? 'alert' : 'status'}
>
	<span class="icon"><Icon icon={variant === 'error' ? CircleAlert : Check} size="18" /></span>
	<span class="text">
		<strong>{title}</strong>
		{#if children}<span class="detail">{@render children()}</span>{/if}
	</span>
	{#if actions}<span class="actions">{@render actions()}</span>{/if}
</div>

<style>
	.toast {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--bz-space-14);
		padding: var(--bz-space-12) var(--bz-space-18);
		border-radius: var(--bz-radius-12);
		background: var(--bz-bg-inverse);
		color: var(--bz-text-inverse);
		font-size: var(--bz-type-size-14);
		box-shadow: var(--bz-shadow-float);
	}

	.toast.with-actions {
		padding-right: var(--bz-space-12);
	}

	.toast[data-variant='error'] {
		background: var(--bz-danger-surface);
		border: var(--bz-stroke-1) solid var(--bz-danger-border);
		color: var(--bz-danger-text);
	}

	.icon {
		display: inline-flex;
		color: var(--bz-success);
	}

	.toast[data-variant='error'] .icon {
		color: var(--bz-danger);
	}

	.text {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-2);
	}

	.detail {
		font-size: var(--bz-type-size-13);
		color: var(--bz-text-inverse-muted);
	}

	.toast[data-variant='error'] .detail {
		color: var(--bz-danger-text-muted);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--bz-space-8);
	}
</style>
