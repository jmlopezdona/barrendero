<!--
  Removable chip of the «Para borrar» panel (add-base-components). The remove button is named
  with `removeLabel` («Quitar <label>», already in the active language) and is at least
  `control.chip-remove` (28 px) wide. A chip is at most `control.chip-max` wide: the text is cut
  with an ellipsis (whole in its `title`) and the remove button stays visible (add-deletion-cart).
-->
<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import Icon from './Icon.svelte';

	type Props = {
		/** Name of the item, e.g. «Caches». */
		label: string;
		/** Accessible name of the remove button, including the label: «Quitar Caches». */
		removeLabel: string;
		/** Already formatted detail shown after the name, e.g. «29,4 GB». */
		detail?: string;
		onremove?: () => void;
	};

	let { label, removeLabel, detail, onremove }: Props = $props();
</script>

<span class="chip">
	<span class="text" title={detail ? `${label} · ${detail}` : label}>
		{detail ? `${label} · ${detail}` : label}
	</span>
	<button type="button" class="remove" aria-label={removeLabel} onclick={() => onremove?.()}>
		<Icon icon={X} size="12" />
	</button>
</span>

<style>
	.chip {
		display: inline-flex;
		align-items: center;
		gap: var(--bz-space-4);
		min-height: var(--bz-space-32);
		padding: 0 var(--bz-space-4) 0 var(--bz-space-10);
		border-radius: var(--bz-radius-full);
		background: var(--bz-accent-chip);
		color: var(--bz-accent-text);
		max-width: var(--bz-control-chip-max);
		box-sizing: border-box;
		font-size: var(--bz-type-size-13);
		white-space: nowrap;
	}

	.text {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.remove {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
		width: var(--bz-control-chip-remove);
		height: var(--bz-control-chip-remove);
		padding: 0;
		border: none;
		border-radius: var(--bz-radius-full);
		background: transparent;
		color: var(--bz-accent-text-muted);
		cursor: pointer;
		transition: background-color var(--bz-motion-fast-duration);
	}

	.remove:hover {
		background: var(--bz-accent-border);
		color: var(--bz-accent-text);
	}
</style>
