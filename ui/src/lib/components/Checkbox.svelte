<!--
  Checkbox (add-base-components, D3): a native input with `accent-color`, so keyboard (Space),
  forms and the «mixed» state come from the webview. Without visible text, pass `aria-label`.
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
		width: var(--bz-control-check);
		height: var(--bz-control-check);
		margin: 0;
		accent-color: var(--bz-accent);
		cursor: inherit;
	}
</style>
