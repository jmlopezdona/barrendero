<!--
  Icon-only button (add-base-components, D1). `label` is required: it is the accessible name,
  and the icon itself is hidden from screen readers.

  With `pressed` it is a two-state (toggle) button: `aria-pressed` tells its state and the name
  stays the same (add-tooltip-toggle, D1). The `track` variant draws it inside a sunken track
  like the ViewToggle's, so it sits next to one as part of the same family: 36 px with a 14 px
  icon in a 44 px track, with the chosen option's fill when pressed and the ring inside.
-->
<script lang="ts">
	import type { Component } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import Icon from './Icon.svelte';

	type Props = Omit<HTMLButtonAttributes, 'children' | 'aria-label'> & {
		icon: Component<{ size?: number; strokeWidth?: number; class?: string }>;
		/** Accessible name, e.g. «Cerrar». Required. */
		label: string;
		variant?: 'outline' | 'ghost' | 'track';
		/**
		 * `dense`: 36 px with a 14 px icon (lists, dialogs). `default`: 44 px with a 20 px icon, as
		 * tall as the header buttons (the Settings gear, add-language-setting).
		 */
		size?: 'dense' | 'default';
		/** Two-state button: pressed or not, announced with `aria-pressed`. */
		pressed?: boolean;
	};

	let {
		icon,
		label,
		variant = 'ghost',
		size = 'dense',
		type = 'button',
		pressed,
		...rest
	}: Props = $props();
</script>

{#snippet button(dense: boolean)}
	<button
		{...rest}
		{type}
		class="icon-button"
		data-variant={variant}
		data-size={dense ? 'dense' : size}
		data-pressed={pressed}
		aria-label={label}
		aria-pressed={pressed}
	>
		<Icon {icon} size={!dense && size === 'default' ? '20' : '14'} />
	</button>
{/snippet}

{#if variant === 'track'}
	<span class="track">{@render button(true)}</span>
{:else}
	{@render button(false)}
{/if}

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

	/* The track variant (add-tooltip-toggle, D1): the same track as the ViewToggle's. */
	.track {
		display: inline-flex;
		flex: none;
		padding: var(--bz-space-3);
		border: var(--bz-stroke-1) solid var(--bz-border);
		border-radius: var(--bz-radius-10);
		background: var(--bz-bg-sunken);
	}

	.icon-button[data-pressed='true'] {
		color: var(--bz-text-primary);
	}

	.icon-button[data-pressed='false'] {
		color: var(--bz-text-secondary);
	}

	.icon-button[data-variant='track'][data-pressed='true'] {
		background: var(--bz-bg-raised);
	}

	.icon-button[data-variant='track']:focus-visible {
		outline-offset: calc(var(--bz-stroke-2) * -1);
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
