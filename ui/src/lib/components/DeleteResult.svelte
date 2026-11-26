<!--
  Result of a deletion with problems (add-deletion-dialog, D8), as in
  docs/design-hifi/03.45-borrado-parcial.png: a summary announced as an alert and one row per item
  with an icon and a text for its state (never the colour alone), its name and size, what
  happened and, for a partly deleted item, the first errors with their path. Presentational: the
  rows come formatted (`resultRows`); the buttons are the dialog's.
-->
<script lang="ts">
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import CircleX from '@lucide/svelte/icons/circle-x';
	import Contrast from '@lucide/svelte/icons/contrast';
	import Icon from './Icon.svelte';

	type Row = {
		id: string | number;
		status: 'deleted' | 'partial' | 'failed';
		/** Accessible name of the state's icon: «Borrado», «Borrado en parte», «No borrado». */
		statusLabel: string;
		name: string;
		size: string;
		detail: string;
		/** A system message, shown as it comes in monospace. */
		systemDetail?: string;
		errors: { path: string; reason: string }[];
		/** «y 120 más». */
		more?: string;
	};

	type Props = {
		summary: string;
		/** Accessible name of the list. */
		label: string;
		rows: Row[];
		[key: `data-${string}`]: unknown;
	};

	let { summary, label, rows, ...rest }: Props = $props();
	const icons = { deleted: CircleCheck, partial: Contrast, failed: CircleX };
</script>

<div class="result" {...rest}>
	<p class="summary" role="alert">{summary}</p>
	<ul class="rows" aria-label={label}>
		{#each rows as row (row.id)}
			<li data-status={row.status}>
				<span class="state">
					<Icon icon={icons[row.status]} size="18" label={row.statusLabel} />
				</span>
				<span class="body">
					<span class="head">
						<strong class="name" title={row.name}>{row.name}</strong>
						<span class="size bz-mono">{row.size}</span>
					</span>
					<span class="detail">{row.detail}</span>
					{#if row.systemDetail}<span class="system bz-mono">{row.systemDetail}</span>{/if}
					{#if row.errors.length > 0}
						<ul class="errors">
							{#each row.errors as error, i (i)}
								<li>
									<span class="path bz-mono">{error.path}</span>
									<span class="reason">{error.reason}</span>
								</li>
							{/each}
						</ul>
					{/if}
					{#if row.more}<span class="more">{row.more}</span>{/if}
				</span>
			</li>
		{/each}
	</ul>
</div>

<style>
	.result {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-18);
		min-width: 0;
	}

	.summary {
		margin: 0;
		font-size: var(--bz-type-size-14);
		line-height: var(--bz-type-line-height-snug);
		color: var(--bz-text-secondary);
	}

	.rows {
		display: flex;
		flex-direction: column;
		max-height: var(--bz-dialog-list-max);
		margin: 0;
		padding: 0;
		overflow-y: auto;
		list-style: none;
		border-radius: var(--bz-radius-10);
		background: var(--bz-bg-code);
	}

	.rows > li {
		display: flex;
		gap: var(--bz-space-12);
		padding: var(--bz-space-12) var(--bz-space-14);
	}

	.rows > li + li {
		border-top: var(--bz-stroke-1) solid var(--bz-bg-raised);
	}

	.state {
		display: flex;
		flex: 0 0 auto;
		padding-top: var(--bz-stroke-1);
	}

	[data-status='deleted'] .state {
		color: var(--bz-success-text);
	}

	[data-status='partial'] .state {
		color: var(--bz-accent);
	}

	[data-status='failed'] .state {
		color: var(--bz-danger);
	}

	.body {
		display: flex;
		flex: 1 1 auto;
		flex-direction: column;
		gap: var(--bz-space-4);
		min-width: 0;
	}

	.head {
		display: flex;
		justify-content: space-between;
		gap: var(--bz-space-12);
		font-size: var(--bz-type-size-14);
	}

	.name {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: var(--bz-type-weight-semibold);
	}

	.size {
		flex: 0 0 auto;
		font-size: var(--bz-type-size-13);
	}

	.detail,
	.more {
		font-size: var(--bz-type-size-13);
		line-height: var(--bz-type-line-height-snug);
		color: var(--bz-text-secondary);
	}

	.more {
		font-size: var(--bz-type-size-12);
	}

	.system {
		font-size: var(--bz-type-size-12);
		color: var(--bz-text-body);
		overflow-wrap: anywhere;
	}

	.errors {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-2);
		margin: var(--bz-space-2) 0 0;
		padding: 0;
		list-style: none;
	}

	.errors li {
		display: flex;
		flex-wrap: wrap;
		gap: var(--bz-space-2) var(--bz-space-8);
		font-size: var(--bz-type-size-12);
	}

	.path {
		color: var(--bz-text-body);
		overflow-wrap: anywhere;
	}

	.reason {
		color: var(--bz-danger-text-muted);
	}
</style>
