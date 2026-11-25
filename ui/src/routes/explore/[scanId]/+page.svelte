<!--
  PROVISIONAL screen (add-scan-progress, D7): where a finished scan, or «Explorar resultados
  parciales», leads until the explorer arrives with add-icicle-explorer (1.4), which replaces it.
  Shows the summary kept by #lib/scan/session.ts; after a reload there is none.
-->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import { Badge, Button, Icon, StatTile } from '#lib/components/index.ts';
	import { formatCount } from '#lib/format/number.ts';
	import { formatBytes } from '#lib/format/size.ts';
	import { i18n } from '#lib/i18n/index.svelte.ts';
	import { getBackend } from '#lib/ipc/index.ts';
	import { forgetResult, scanResult } from '#lib/scan/session.ts';

	const scanId = $derived(Number(page.params.scanId));
	const result = $derived(Number.isInteger(scanId) ? scanResult(scanId) : undefined);
	const t = $derived(i18n.t);
	const language = $derived(i18n.language);

	async function back() {
		if (result) {
			forgetResult(result.scanId);
			await (await getBackend()).closeScan(result.scanId);
		}
		goto(resolve('/'));
	}
</script>

<main class="screen">
	{#if result}
		<header class="head">
			<h1 class="title">{result.drive}</h1>
			<Badge variant={result.complete ? 'neutral' : 'review'}>
				{result.complete ? t.results.complete : t.results.partial}
			</Badge>
		</header>
		<p class="secondary">
			{result.complete ? t.results.completeText : t.results.partialText}
		</p>
		<section class="stats" aria-label={t.results.summary} data-testid="results-summary">
			<StatTile label={t.results.totalSize} value={formatBytes(result.bytes, language)} />
			<StatTile label={t.scan.files} value={formatCount(result.files, language)} />
			<StatTile label={t.scan.folders} value={formatCount(result.dirs, language)} />
			<StatTile label={t.results.unreadable} value={formatCount(result.unreadable, language)} />
		</section>
	{:else}
		<h1 class="title">{t.results.noneTitle}</h1>
		<p class="secondary">{t.results.noneText}</p>
	{/if}
	<div>
		<Button onclick={back}>
			<Icon icon={ArrowLeft} size="18" />
			{t.common.backToDrives}
		</Button>
	</div>
</main>

<style>
	.screen {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-24);
		padding: var(--bz-space-40) var(--bz-space-48);
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--bz-space-14);
	}

	.title {
		margin: 0;
		font-size: var(--bz-type-size-26);
		font-weight: var(--bz-type-weight-bold);
		letter-spacing: var(--bz-type-tracking-tight);
	}

	.secondary {
		margin: 0;
		color: var(--bz-text-secondary);
	}

	.stats {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(calc(var(--bz-space-40) * 5), 1fr));
		gap: var(--bz-space-12);
	}
</style>
