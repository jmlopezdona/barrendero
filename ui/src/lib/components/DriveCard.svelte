<!--
  Drive card (add-drive-listing): docs/design-hifi/01-unidades-*.png and mesas 01.3–01.5.
  Presentational: every text arrives formatted («79 %», «782 GB / 995 GB», «212 GB libres») and
  the buttons come in the `actions` snippet. Without `usage` the drive did not report its space
  and the card shows `unresponsiveText` («No responde») and `noSpaceText` («Sin datos de
  espacio»), also already in the active language (add-i18n-foundation, D4).
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import HardDrive from '@lucide/svelte/icons/hard-drive';
	import Card from './Card.svelte';
	import Icon from './Icon.svelte';
	import UsageBar from './UsageBar.svelte';

	type Props = {
		name: string;
		/** «SSD interno · APFS». */
		subtitle: string;
		/** «Sin analizar» or «Analizado hace 2 días». */
		status: string;
		/** Space in bytes for the bar; omit it when the drive does not respond. */
		usage?: { total: number; used: number };
		percent?: string;
		usedOfTotal?: string;
		freeLabel?: string;
		/** Accessible summary of the bar: «79 % usado: 782 GB de 995 GB, 212 GB libres». */
		barLabel?: string;
		/** Usage above 85 %: warning colour on the bar and the free space. */
		warning?: boolean;
		/** Shown instead of the percentage without `usage`: «No responde». */
		unresponsiveText?: string;
		/** Shown instead of the free space without `usage`: «Sin datos de espacio». */
		noSpaceText?: string;
		actions?: Snippet;
		'data-testid'?: string;
	};

	let {
		name,
		subtitle,
		status,
		usage,
		percent,
		usedOfTotal,
		freeLabel,
		barLabel = '',
		warning = false,
		unresponsiveText,
		noSpaceText,
		actions,
		...rest
	}: Props = $props();
</script>

<Card as="article" {...rest} aria-label={name}>
	<div class="content" data-unresponsive={usage ? undefined : ''}>
		<div class="head">
			<div class="tile"><Icon icon={HardDrive} size="22" /></div>
			<div class="names">
				<h3 class="name" title={name}>{name}</h3>
				<span class="subtitle">{subtitle}</span>
			</div>
		</div>

		<div class="stats">
			{#if usage}
				<div class="between baseline">
					<span class="percent">{percent}</span>
					<span class="used bz-mono">{usedOfTotal}</span>
				</div>
				<UsageBar total={usage.total} used={usage.used} label={barLabel} />
				<div class="between">
					<span class="free" class:warning>{freeLabel}</span>
					<span class="status">{status}</span>
				</div>
			{:else}
				<span class="percent muted">{unresponsiveText}</span>
				<div class="track" aria-hidden="true"></div>
				<div class="between">
					<span class="free">{noSpaceText}</span>
					<span class="status">{status}</span>
				</div>
			{/if}
		</div>

		{#if actions}
			<div class="actions">{@render actions()}</div>
		{/if}
	</div>
</Card>

<style>
	.content {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-18);
		min-width: 0;
	}

	.head {
		display: flex;
		align-items: center;
		gap: var(--bz-space-14);
		min-width: 0;
	}

	.tile {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: var(--bz-tile-md);
		height: var(--bz-tile-md);
		border-radius: var(--bz-radius-10);
		background: var(--bz-bg-raised);
		color: var(--bz-text-body);
	}

	.names {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-2);
		min-width: 0;
	}

	.name {
		margin: 0;
		overflow: hidden;
		font-size: var(--bz-type-size-17);
		font-weight: var(--bz-type-weight-semibold);
		line-height: var(--bz-type-line-height-snug);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.subtitle,
	.status {
		color: var(--bz-text-secondary);
		font-size: var(--bz-type-size-13);
	}

	.stats {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-8);
	}

	.between {
		display: flex;
		justify-content: space-between;
		gap: var(--bz-space-8);
		font-size: var(--bz-type-size-13);
	}

	.baseline {
		align-items: baseline;
	}

	.percent {
		font-size: var(--bz-type-size-26);
		font-weight: var(--bz-type-weight-bold);
		line-height: var(--bz-type-line-height-tight);
		letter-spacing: var(--bz-type-tracking-tight);
		font-variant-numeric: tabular-nums;
	}

	.percent.muted {
		color: var(--bz-text-secondary);
	}

	.used {
		color: var(--bz-text-secondary);
		font-size: var(--bz-type-size-13);
		white-space: nowrap;
	}

	.free {
		color: var(--bz-text-body);
		font-weight: var(--bz-type-weight-medium);
	}

	.free.warning {
		color: var(--bz-usage-warning);
	}

	.track {
		height: var(--bz-bar-sm);
		border-radius: var(--bz-radius-6);
		background: var(--bz-border);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--bz-space-10);
	}

	.actions > :global(*) {
		flex: 1 1 auto;
	}
</style>
