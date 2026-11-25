<!--
  Checkbox (add-base-components, D3): a native input, so keyboard (Space), forms and the «mixed»
  state come from the webview, drawn with `appearance: none` and tokens so it looks the same in
  WebKit and WebView2 (WebKit tints `accent-color`). Without visible text, pass `aria-label`.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';

	type Props = Omit<HTMLInputAttributes, 'type' | 'checked' | 'children'> & {
		checked?: boolean;
		/** Partially selected: shown with a dash and announced as «mixed». */
		indeterminate?: boolean;
		/** Visible label; or use `children` for richer content. */
		label?: string;
		children?: Snippet;
	};

	let {
		checked = $bindable(false),
		indeterminate = $bindable(false),
		disabled = false,
		label,
		children,
		...rest
	}: Props = $props();
</script>

<label class="checkbox" class:disabled>
	<input {...rest} type="checkbox" bind:checked bind:indeterminate {disabled} />
	{#if children}{@render children()}{:else if label}<span>{label}</span>{/if}
</label>

<style>
	.checkbox {
		display: inline-flex;
		align-items: center;
		gap: var(--bz-space-8);
		min-height: var(--bz-target-dense);
		color: var(--bz-text-primary);
		font-size: var(--bz-type-size-14);
		cursor: pointer;
	}

	.checkbox.disabled {
		color: var(--bz-text-disabled);
		cursor: not-allowed;
	}

	input {
		flex: none;
		position: relative;
		display: inline-grid;
		place-content: center;
		width: var(--bz-control-check);
		height: var(--bz-control-check);
		margin: 0;
		appearance: none;
		border: var(--bz-stroke-1) solid var(--bz-border-hover);
		border-radius: var(--bz-radius-4);
		background: var(--bz-bg-raised);
		cursor: inherit;
		transition-property: background-color, border-color;
		transition-duration: var(--bz-motion-fast-duration);
	}

	input:checked,
	input:indeterminate {
		border-color: var(--bz-accent);
		background: var(--bz-accent);
	}

	/* Check mark: an L rotated 45°, drawn in the text colour used on accent. */
	input:checked::before {
		content: '';
		width: calc(var(--bz-control-check) * 0.28);
		height: calc(var(--bz-control-check) * 0.55);
		margin-top: calc(var(--bz-control-check) * -0.12);
		border-right: var(--bz-stroke-2) solid var(--bz-text-inverse);
		border-bottom: var(--bz-stroke-2) solid var(--bz-text-inverse);
		transform: rotate(45deg);
	}

	/* Indeterminate: a dash. */
	input:indeterminate::before {
		content: '';
		width: calc(var(--bz-control-check) * 0.55);
		height: var(--bz-stroke-2);
		border: none;
		background: var(--bz-text-inverse);
		transform: none;
	}

	input:disabled {
		border-color: var(--bz-border);
		background: var(--bz-bg-surface);
	}

	input:disabled:checked,
	input:disabled:indeterminate {
		border-color: var(--bz-accent-disabled-surface);
		background: var(--bz-accent-disabled-surface);
	}
</style>
