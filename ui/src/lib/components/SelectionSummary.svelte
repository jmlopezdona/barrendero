<!--
  Summary of what is selected (add-suggestions-screen, D8), as in
  docs/design-hifi/04-sugerencias-macos.png: an accent card with «Seleccionado», the total in large
  monospace digits, a detail line, two secondary actions («Solo las seguras», «Ninguna»), the main
  action («Revisar y borrar…», which may be disabled) and a note. The total and the detail are a
  status region, so a change is announced. `busy`: shapes instead of the total, every action
  disabled. Presentational: texts arrive formatted, the actions are callbacks.
  add-ai-drive-analysis (04.11): `extra` is one more line of the status after the detail, with the
  `sparkles` icon («Incluye 1 sugerencia de Claude»).
-->
<script lang="ts">
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import Button from './Button.svelte';
	import Icon from './Icon.svelte';

	type Action = { label: string; onclick: () => void; disabled?: boolean };

	type Props = {
		/** Accessible name of the card, e.g. «Resumen de lo seleccionado». */
		label: string;
		/** «Seleccionado». */
		heading: string;
		/** «116 GB», «0 B». */
		total: string;
		/** «5 de 8 sugerencias · hasta 328 GB libres al borrarlas». */
		detail: string;
		/** «Incluye 1 sugerencia de Claude», under the detail. */
		extra?: string;
		/** Nothing selected: the total is shown dimmed. */
		empty?: boolean;
		/** While the suggestions are being computed. */
		busy?: boolean;
		secondary: Action[];
		primary: Action;
		note?: string;
		[key: `data-${string}`]: unknown;
	};

	let {
		label,
		heading,
		total,
		detail,
		extra,
		empty = false,
		busy = false,
		secondary,
		primary,
		note,
		...rest
	}: Props = $props();
</script>

<aside class="summary" aria-label={label} aria-busy={busy} {...rest}>
	<span class="heading">{heading}</span>
	<div class="status" role="status">
		{#if busy}
			<span class="total-shape" aria-hidden="true"></span>
		{:else}
			<span class="total bz-type-display" class:empty>{total}</span>
		{/if}
		<span class="detail">{detail}</span>
		{#if extra && !busy}
			<span class="extra"><Icon icon={Sparkles} size="14" />{extra}</span>
		{/if}
	</div>
	<div class="secondary">
		{#each secondary as action (action.label)}
			<Button
				tone="accent"
				size="dense"
				disabled={busy || action.disabled}
				onclick={action.onclick}
			>
				{action.label}
			</Button>
		{/each}
	</div>
	<div class="primary">
		<Button variant="primary" disabled={busy || primary.disabled} onclick={primary.onclick}>
			{primary.label}
		</Button>
	</div>
	{#if note}<p class="note">{note}</p>{/if}
</aside>

<style>
	.summary {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-16);
		padding: var(--bz-space-22);
		border: var(--bz-stroke-1) solid var(--bz-accent-border);
		border-radius: var(--bz-radius-16);
		background: var(--bz-accent-surface);
	}

	.heading {
		font-size: var(--bz-type-size-13);
		color: var(--bz-accent-text-muted);
	}

	.status {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-16);
	}

	.total {
		color: var(--bz-accent);
	}

	.total.empty {
		color: var(--bz-accent-disabled-text);
	}

	.total-shape {
		width: var(--bz-suggest-total-w);
		height: var(--bz-suggest-total-h);
		border-radius: var(--bz-radius-8);
		background: var(--bz-accent-disabled-surface);
	}

	.detail {
		font-size: var(--bz-type-size-14);
		line-height: var(--bz-type-line-height-snug);
		color: var(--bz-accent-text-muted);
	}

	.extra {
		display: flex;
		align-items: center;
		gap: var(--bz-space-6);
		margin-top: calc(var(--bz-space-8) - var(--bz-space-16));
		font-size: var(--bz-type-size-13);
		color: var(--bz-accent-text-muted);
	}

	.extra :global(svg) {
		color: var(--bz-accent);
	}

	.secondary {
		display: flex;
		flex-wrap: wrap;
		gap: var(--bz-space-8);
	}

	.primary > :global(button) {
		width: 100%;
		min-height: var(--bz-suggest-total-h);
	}

	.note {
		margin: 0;
		font-size: var(--bz-type-size-12);
		line-height: var(--bz-type-line-height-normal);
		color: var(--bz-accent-text-subtle);
	}
</style>
