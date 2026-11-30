<!--
  Action button (add-base-components, D1). Variants from 05-sistema-de-diseno.png; `tone` adapts
  the button to the surface it sits on (accent banner, error toast, light toast).
  While `loading`, it keeps its width, is announced as busy and ignores activation.
  `icon` puts a decorative icon before the text (update-panel-navigation, D3); the text is cut
  with an ellipsis when the button is narrower than it. `iconTone="accent"` paints the icon in
  the accent colour, as in the Explorer's access to the scan's notices (add-explorer-scan-notices).
-->
<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Icon from './Icon.svelte';

	type Props = Omit<HTMLButtonAttributes, 'children'> & {
		variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
		/** Surface the button sits on. `inverse` is the light toast. */
		tone?: 'default' | 'accent' | 'danger' | 'inverse';
		/** `dense` (36 px) for secondary controls in dense lists and toasts. */
		size?: 'default' | 'dense';
		loading?: boolean;
		/** A Lucide icon shown before the text; decorative (hidden from screen readers). */
		icon?: Component<{ size?: number; strokeWidth?: number; class?: string }>;
		/** Colour of the icon: the text's (default) or the accent. */
		iconTone?: 'default' | 'accent';
		children: Snippet;
	};

	let {
		variant = 'secondary',
		tone = 'default',
		size = 'default',
		loading = false,
		icon,
		iconTone = 'default',
		disabled = false,
		type = 'button',
		onclick,
		children,
		...rest
	}: Props = $props();

	function handleClick(event: MouseEvent & { currentTarget: EventTarget & HTMLButtonElement }) {
		if (loading) {
			event.preventDefault();
			return;
		}
		onclick?.(event);
	}
</script>

<button
	{...rest}
	{type}
	class="button"
	data-variant={variant}
	data-tone={tone}
	data-size={size}
	{disabled}
	aria-busy={loading || undefined}
	aria-disabled={loading || undefined}
	onclick={handleClick}
>
	<span class="label" class:hidden={loading} class:with-icon={icon}>
		{#if icon && iconTone === 'accent'}<span class="icon-accent">
				<Icon {icon} size="14" />
			</span>{:else if icon}<Icon {icon} size="14" />{/if}
		<span class="text">{@render children()}</span>
	</span>
	{#if loading}
		<span class="spinner"><Icon icon={LoaderCircle} size="18" /></span>
	{/if}
</button>

<style>
	.icon-accent {
		display: inline-flex;
		color: var(--bz-accent);
	}

	.button {
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--bz-space-8);
		min-height: var(--bz-target-min);
		padding: 0 var(--bz-space-18);
		border-radius: var(--bz-radius-10);
		border: var(--bz-stroke-1) solid transparent;
		background: transparent;
		color: var(--bz-text-primary);
		font-family: var(--bz-type-family-sans);
		font-size: var(--bz-type-size-14);
		font-weight: var(--bz-type-weight-semibold);
		line-height: var(--bz-type-line-height-tight);
		max-width: 100%;
		white-space: nowrap;
		cursor: pointer;
		transition-property: background-color, border-color, color, filter;
		transition-duration: var(--bz-motion-fast-duration);
	}

	.button[data-size='dense'] {
		min-height: var(--bz-target-dense);
		padding: 0 var(--bz-space-14);
		border-radius: var(--bz-radius-8);
	}

	/* Primary */
	.button[data-variant='primary'] {
		background: var(--bz-accent);
		color: var(--bz-text-inverse);
	}
	.button[data-variant='primary']:hover:not(:disabled, [aria-busy]) {
		background: var(--bz-accent-hover);
	}
	.button[data-variant='primary'][data-tone='inverse'] {
		background: var(--bz-bg-canvas);
		color: var(--bz-text-primary);
	}
	.button[data-variant='primary'][data-tone='inverse']:hover:not(:disabled, [aria-busy]) {
		background: var(--bz-bg-raised);
	}
	.button[data-variant='primary']:disabled {
		background: var(--bz-accent-disabled-surface);
		color: var(--bz-accent-disabled-text);
	}

	/* Danger */
	.button[data-variant='danger'] {
		background: var(--bz-danger);
		color: var(--bz-text-inverse);
	}
	.button[data-variant='danger']:hover:not(:disabled, [aria-busy]) {
		filter: brightness(1.12);
	}
	.button[data-variant='danger']:disabled {
		background: var(--bz-danger-surface);
		color: var(--bz-text-disabled);
	}

	/* Secondary: bordered. The neutral one has its own fill so that it reads as a button on any
	   background (improve-dialog-close-and-focus, D4); the toned ones are tinted by the coloured
	   surface they sit on. */
	.button[data-variant='secondary'] {
		font-weight: var(--bz-type-weight-medium);
	}
	.button[data-variant='secondary'][data-tone='default'] {
		background: var(--bz-button-secondary-surface);
		border-color: var(--bz-button-secondary-border);
	}
	.button[data-variant='secondary'][data-tone='default']:hover:not(:disabled, [aria-busy]) {
		border-color: var(--bz-button-secondary-border-hover);
	}
	.button[data-variant='secondary'][data-tone='accent'] {
		border-color: var(--bz-accent-border-strong);
		color: var(--bz-accent-text);
		font-weight: var(--bz-type-weight-semibold);
	}
	.button[data-variant='secondary'][data-tone='accent']:hover:not(:disabled, [aria-busy]) {
		border-color: var(--bz-accent);
	}
	.button[data-variant='secondary'][data-tone='danger'] {
		border-color: var(--bz-danger-border);
		color: var(--bz-danger-text);
		font-weight: var(--bz-type-weight-semibold);
	}
	.button[data-variant='secondary'][data-tone='danger']:hover:not(:disabled, [aria-busy]) {
		border-color: var(--bz-danger);
	}
	.button[data-variant='secondary'][data-tone='inverse'] {
		border-color: var(--bz-border-inverse);
		color: var(--bz-text-inverse);
		font-weight: var(--bz-type-weight-semibold);
	}
	.button[data-variant='secondary'][data-tone='inverse']:hover:not(:disabled, [aria-busy]) {
		border-color: var(--bz-text-inverse);
	}

	/* Ghost */
	.button[data-variant='ghost'] {
		font-weight: var(--bz-type-weight-medium);
	}
	.button[data-variant='ghost']:hover:not(:disabled, [aria-busy]) {
		background: var(--bz-bg-row-hover);
	}
	/* A link-like action (add-ai-folder-explain): «Ver lo que se envió», «Informe de Claude». */
	.button[data-variant='ghost'][data-tone='accent'] {
		color: var(--bz-accent);
	}
	.button[data-variant='ghost'][data-tone='accent']:hover:not(:disabled, [aria-busy]) {
		color: var(--bz-accent-hover);
	}

	.button[data-variant='secondary']:disabled,
	.button[data-variant='ghost']:disabled {
		background: transparent;
		border-color: var(--bz-border);
		color: var(--bz-text-disabled);
	}

	.button:disabled {
		cursor: not-allowed;
	}

	.button[aria-busy] {
		cursor: progress;
	}

	.label {
		display: inline-flex;
		align-items: center;
		gap: var(--bz-space-8);
		min-width: 0;
	}

	.label.with-icon {
		gap: var(--bz-space-6);
	}

	.label :global(.bz-icon) {
		flex: none;
	}

	.text {
		overflow: hidden;
		text-overflow: ellipsis;
	}

	/* Transparent but still laid out and named: the button keeps its width and its accessible
	   name while loading (visibility: hidden would drop the name). */
	.hidden {
		opacity: 0;
	}

	.spinner {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.spinner :global(svg) {
		animation: spin var(--bz-motion-spin-duration) linear infinite;
	}

	@media (prefers-reduced-motion: reduce) {
		.spinner :global(svg) {
			animation: none;
		}
	}

	@keyframes spin {
		to {
			transform: rotate(1turn);
		}
	}
</style>
