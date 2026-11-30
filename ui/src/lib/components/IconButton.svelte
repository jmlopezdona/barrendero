<!--
  Icon-only button (add-base-components, D1). `label` is required: it is the accessible name,
  and the icon itself is hidden from screen readers.
-->
<script lang="ts">
	import type { Component } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import Icon from './Icon.svelte';

	type Props = Omit<HTMLButtonAttributes, 'children' | 'aria-label'> & {
		icon: Component<{ size?: number; strokeWidth?: number; class?: string }>;
		/** Accessible name, e.g. «Cerrar». Required. */
		label: string;
		variant?: 'outline' | 'ghost';
		/**
		 * `dense`: 36 px with a 14 px icon (lists, dialogs). `default`: 44 px with a 20 px icon, as
		 * tall as the header buttons (the Settings gear, add-language-setting).
		 */
		size?: 'dense' | 'default';
	};

	let {
		icon,
		label,
		variant = 'ghost',
		size = 'dense',
		type = 'button',
		...rest
	}: Props = $props();
</script>

<button
	{...rest}
	{type}
	class="icon-button"
	data-variant={variant}
	data-size={size}
	aria-label={label}
>
	<Icon {icon} size={size === 'default' ? '20' : '14'} />
</button>

<style>
	.icon-button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
		width: var(--bz-target-dense);
		height: var(--bz-target-dense);
		padding: 0;
		border-radius: var(--bz-radius-8);
		border: var(--bz-stroke-1) solid transparent;
		background: transparent;
		color: var(--bz-text-body);
		cursor: pointer;
		transition-property: background-color, border-color, color;
		transition-duration: var(--bz-motion-fast-duration);
	}

	.icon-button[data-size='default'] {
		width: var(--bz-target-min);
		height: var(--bz-target-min);
		border-radius: var(--bz-radius-10);
	}

	/* Same fill and border as the neutral secondary Button (improve-dialog-close-and-focus, D4). */
	.icon-button[data-variant='outline'] {
		background: var(--bz-button-secondary-surface);
		border-color: var(--bz-button-secondary-border);
	}

	.icon-button:hover:not(:disabled) {
		background: var(--bz-bg-row-hover);
		color: var(--bz-text-primary);
	}

	.icon-button[data-variant='outline']:hover:not(:disabled) {
		background: var(--bz-button-secondary-surface);
		border-color: var(--bz-button-secondary-border-hover);
	}

	.icon-button:disabled {
		color: var(--bz-text-disabled);
		cursor: not-allowed;
	}

	.icon-button[data-variant='outline']:disabled {
		background: transparent;
		border-color: var(--bz-border);
	}
</style>
