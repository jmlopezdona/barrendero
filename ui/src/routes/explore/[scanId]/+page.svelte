<!--
  Explorer (add-icicle-explorer, D5): the scanned drive as an icicle. Header (back to Drives,
  drive, when and how many files, «Análisis parcial», «Reanalizar»), drive space (used / free),
  breadcrumbs, icicle, legend and, as the only right column, the selection card. States:
  docs/design-hifi/03.9–03.18. Everything comes from the tree the backend keeps for `scanId`.
-->
<script lang="ts" module>
	/** `kind.cache` → `var(--bz-kind-cache)`. */
	function cssToken(name: string): string {
		return `var(--bz-${name.replaceAll('.', '-')})`;
	}

	/**
	 * Frame times of the icicle, for the RNF-2 measurement in the browser (ui/e2e/perf.test.ts).
	 * Only with the simulated backend: the real app never exposes it.
	 */
	type Stats = { frames: number[]; navigations: number[] };
	function stats(): Stats | undefined {
		return (window as unknown as { __barrenderoIcicleStats?: Stats }).__barrenderoIcicleStats;
	}

	function recordFrame(ms: number) {
		stats()?.frames.push(ms);
	}
</script>

<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import Brush from '@lucide/svelte/icons/brush';
	import { Badge, Breadcrumbs, Button, Icon, Legend, UsageBar } from '#lib/components/index.ts';
	import { driveName } from '#lib/drives/labels.ts';
	import { DEPTH, Explorer } from '#lib/explore/state.svelte.ts';
	import { scanTime } from '#lib/explore/scan-time.ts';
	import {
		blockLabel,
		blockName,
		crumbs,
		headerMeta,
		legendItems,
		nodePath,
		selectionCard
	} from '#lib/explore/texts.ts';
	import { formatBytes } from '#lib/format/size.ts';
	import { i18n } from '#lib/i18n/index.svelte.ts';
	import { getBackend, type NodeId } from '#lib/ipc/index.ts';
	import Icicle from '#lib/viz/icicle/Icicle.svelte';

	const t = $derived(i18n.t);
	const language = $derived(i18n.language);
	const scanId = Number(page.params.scanId);

	let explorer = $state<Explorer>();
	/** Time the page was opened, for «Analizado hace…» (it does not tick while open). */
	const openedAt = Date.now();

	const summary = $derived(explorer?.summary);
	const view = $derived(explorer?.view);
	const drive = $derived(explorer?.drive);
	const rootName = $derived(drive ? driveName(t, drive) : (summary?.rootPath ?? ''));
	const isRoot = $derived(explorer?.isRoot ?? true);
	const finishedAt = scanTime(scanId);

	const meta = $derived(
		summary
			? headerMeta(
					t,
					language,
					summary.files,
					finishedAt === undefined ? undefined : openedAt - finishedAt
				)
			: ''
	);
	const card = $derived(
		view && summary && explorer
			? selectionCard(
					t,
					language,
					view,
					explorer.selected,
					{ name: rootName, path: summary.rootPath, isRoot },
					drive?.space?.totalBytes
				)
			: undefined
	);
	const focusName = $derived(view ? blockName(t, view.nodes[0], rootName, isRoot) : '');
	const space = $derived(drive?.space);

	onMount(() => {
		(async () => {
			const backend = await getBackend();
			const next = new Explorer(backend, scanId);
			explorer = next;
			await next.load();
		})();
	});

	// Time from asking for a view to having it, for the same measurement.
	$effect(() => {
		const last = explorer?.lastNavigation;
		if (last) stats()?.navigations.push(last.ms);
	});

	async function back() {
		await explorer?.close();
		goto(resolve('/'));
	}

	async function rescan() {
		const id = drive?.id ?? summary?.rootPath;
		await explorer?.close();
		if (id) goto(resolve('/scan/[id]', { id: encodeURIComponent(id) }));
		else goto(resolve('/'));
	}

	function enter(id: NodeId) {
		explorer?.focus(id);
	}
</script>

<main class="screen">
	<header class="header">
		<div class="identity">
			<button type="button" class="logo" aria-label={t.common.backToDrives} onclick={back}>
				<Icon icon={Brush} size="22" />
			</button>
			{#if explorer?.status === 'ready' && summary}
				<h1 class="drive" title={rootName}>{rootName}</h1>
				<span class="meta" data-testid="explore-meta">{meta}</span>
				{#if !summary.complete}
					<Badge variant="review">{t.explore.partial}</Badge>
				{/if}
			{:else if explorer?.status !== 'error'}
				<span class="skeleton-line title" aria-hidden="true"></span>
				<span class="skeleton-line meta-line" aria-hidden="true"></span>
			{/if}
		</div>
		{#if explorer?.status === 'ready'}
			<Button onclick={rescan}>{t.explore.rescan}</Button>
		{/if}
	</header>

	{#if explorer?.status === 'error'}
		<section class="empty" data-testid="explore-error">
			<h1 class="empty-title">
				{explorer.error === 'scanNotOpen' ? t.explore.noneTitle : t.explore.errorTitle}
			</h1>
			<p class="secondary">
				{#if explorer.error === 'scanNotOpen'}
					{t.explore.noneText}
				{:else if explorer.error && explorer.error !== 'unknown'}
					{t.explore.treeErrors[explorer.error]}
				{/if}
			</p>
			<div><Button onclick={back}>{t.common.backToDrives}</Button></div>
		</section>
	{:else if explorer?.status === 'ready' && view && summary && card}
		{#if space}
			<section class="panel space" aria-label={t.explore.space} data-testid="explore-space">
				<div class="free">
					<span class="free-size bz-mono">{formatBytes(space.availableBytes, language)}</span>
					<span class="secondary">{t.explore.freeOf(formatBytes(space.totalBytes, language))}</span>
				</div>
				<UsageBar
					mode="stacked"
					total={space.totalBytes}
					used={space.usedBytes}
					label={t.explore.usageSummary(
						formatBytes(space.usedBytes, language),
						formatBytes(space.availableBytes, language),
						formatBytes(space.totalBytes, language)
					)}
				/>
				<div class="space-legend">
					<span class="key">
						<span class="swatch used" aria-hidden="true"></span>{t.explore.used}
						<span>{formatBytes(space.usedBytes, language)}</span>
					</span>
					<span class="key">
						<span class="swatch free-swatch" aria-hidden="true"></span>{t.explore.free}
						<span>{formatBytes(space.availableBytes, language)}</span>
					</span>
				</div>
			</section>
		{/if}

		<div class="body">
			<section class="map" aria-label={t.explore.map}>
				<Breadcrumbs
					label={t.common.breadcrumbs}
					items={crumbs(view, rootName).map((c) => ({ id: String(c.id), label: c.label }))}
					onselect={(id) => explorer?.focus(Number(id))}
				/>
				<Icicle
					{view}
					selected={explorer.selected}
					depth={DEPTH}
					canGoUp={!isRoot}
					label={t.explore.map}
					texts={{
						root: rootName,
						other: t.explore.otherFiles,
						size: (bytes) => formatBytes(bytes, language)
					}}
					blockLabel={(i) => blockLabel(t, language, view.nodes[i], rootName, isRoot)}
					tooltip={(i) => ({
						name: blockName(t, view.nodes[i], rootName, isRoot),
						size: formatBytes(view.nodes[i].bytes, language),
						path: nodePath(view, i, summary.rootPath)
					})}
					announcement={t.explore.showing(focusName)}
					onselect={(i) => explorer?.select(i)}
					onenter={enter}
					onup={() => explorer?.up()}
					onframe={(ms) => recordFrame(ms)}
				/>
				<div class="foot">
					<Legend
						label={t.explore.legend}
						items={legendItems(t)}
						fileLabel={t.explore.fileLegend}
					/>
					<span class="secondary hint">{t.explore.hint}</span>
				</div>
			</section>

			<aside class="side" aria-label={t.explore.selection}>
				<section class="panel selection" data-testid="selection-card">
					<div class="selection-head">
						<span class="swatch big" aria-hidden="true" style:background={cssToken(card.color)}
						></span>
						<h2 class="selection-name" title={card.name}>{card.name}</h2>
						{#if card.isFile}
							<Badge>{t.explore.file}</Badge>
						{/if}
					</div>
					<span class="selection-path bz-mono" title={card.path}>{card.path}</span>
					<div class="selection-figures">
						<strong class="selection-size bz-mono">{card.size}</strong>
						<span class="selection-detail">{card.detail}</span>
					</div>
				</section>
			</aside>
		</div>
	{:else}
		<div
			class="loading"
			aria-busy="true"
			aria-label={t.explore.loading}
			data-testid="explore-loading"
		>
			<div class="panel space" aria-hidden="true">
				<span class="skeleton-line big-line"></span>
				<span class="skeleton-line bar-line"></span>
				<span class="skeleton-line legend-line"></span>
			</div>
			<div class="body" aria-hidden="true">
				<div class="map">
					<span class="skeleton-line crumb-line"></span>
					<div class="skeleton-icicle">
						<span class="skeleton-row r0"></span>
						<span class="skeleton-row r1"></span>
						<span class="skeleton-row r2"></span>
						<span class="skeleton-row r3"></span>
					</div>
				</div>
				<div class="side panel">
					<span class="skeleton-line title"></span>
					<span class="skeleton-line meta-line"></span>
					<span class="skeleton-line size-line"></span>
				</div>
			</div>
		</div>
	{/if}
</main>

<style>
	.screen {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-20);
		padding: var(--bz-space-24) var(--bz-space-32) var(--bz-space-40);
	}

	.header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--bz-space-12) var(--bz-space-20);
	}

	.identity {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--bz-space-12);
		min-width: 0;
	}

	.logo {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: var(--bz-tile-md);
		height: var(--bz-tile-md);
		padding: 0;
		border: none;
		border-radius: var(--bz-radius-10);
		background: var(--bz-accent);
		color: var(--bz-text-inverse);
		cursor: pointer;
	}

	.logo:hover {
		background: var(--bz-accent-hover);
	}

	.drive {
		margin: 0;
		padding: 0 var(--bz-space-4);
		max-width: calc(var(--bz-dialog-md) - var(--bz-space-40));
		overflow: hidden;
		font-size: var(--bz-type-size-17);
		font-weight: var(--bz-type-weight-semibold);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.meta {
		font-size: var(--bz-type-size-13);
		color: var(--bz-text-secondary);
	}

	.secondary {
		margin: 0;
		color: var(--bz-text-secondary);
	}

	.panel {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-10);
		padding: var(--bz-space-18) var(--bz-space-20);
		border: var(--bz-stroke-1) solid var(--bz-border);
		border-radius: var(--bz-radius-14);
		background: var(--bz-bg-surface);
	}

	.free {
		display: flex;
		align-items: baseline;
		gap: var(--bz-space-10);
	}

	.free-size {
		font-size: var(--bz-type-size-28);
		font-weight: var(--bz-type-weight-bold);
		letter-spacing: var(--bz-type-tracking-tight);
	}

	.space-legend {
		display: flex;
		flex-wrap: wrap;
		gap: var(--bz-space-6) var(--bz-space-20);
		font-size: var(--bz-type-size-13);
		color: var(--bz-text-body);
	}

	.key {
		display: flex;
		align-items: center;
		gap: var(--bz-space-6);
	}

	.swatch {
		flex: none;
		width: var(--bz-space-10);
		height: var(--bz-space-10);
		border-radius: var(--bz-radius-3);
	}

	.swatch.used {
		background: var(--bz-usage-used);
	}

	.swatch.free-swatch {
		box-sizing: border-box;
		background: var(--bz-usage-free);
		border: var(--bz-stroke-1) solid var(--bz-border-hover);
	}

	.swatch.big {
		width: var(--bz-space-12);
		height: var(--bz-space-12);
	}

	.body {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: var(--bz-space-20);
	}

	.map {
		display: flex;
		flex: 999 1 calc(var(--bz-space-40) * 16);
		flex-direction: column;
		gap: var(--bz-space-12);
		min-width: 0;
	}

	.map :global(nav) {
		min-height: var(--bz-target-min);
	}

	.foot {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--bz-space-10) var(--bz-space-24);
		font-size: var(--bz-type-size-13);
	}

	.side {
		display: flex;
		flex: 1 1 calc(var(--bz-space-40) * 9);
		flex-direction: column;
		gap: var(--bz-space-14);
		min-width: 0;
	}

	.selection {
		gap: var(--bz-space-8);
		padding: var(--bz-space-18);
	}

	.selection-head {
		display: flex;
		align-items: center;
		gap: var(--bz-space-10);
		min-width: 0;
	}

	.selection-name {
		margin: 0;
		min-width: 0;
		overflow: hidden;
		font-size: var(--bz-type-size-18);
		font-weight: var(--bz-type-weight-semibold);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.selection-path {
		overflow: hidden;
		font-size: var(--bz-type-size-12);
		color: var(--bz-text-secondary);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.selection-figures {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--bz-space-20);
		font-size: var(--bz-type-size-13);
		color: var(--bz-text-body);
	}

	.selection-size {
		font-size: var(--bz-type-size-20);
		color: var(--bz-text-primary);
	}

	.empty {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--bz-space-16);
		max-width: var(--bz-dialog-md);
		padding: var(--bz-space-40) var(--bz-space-16);
	}

	.empty-title {
		margin: 0;
		font-size: var(--bz-type-size-28);
		font-weight: var(--bz-type-weight-bold);
		letter-spacing: var(--bz-type-tracking-tight);
	}

	.loading {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-20);
	}

	.skeleton-line,
	.skeleton-row {
		display: block;
		border-radius: var(--bz-radius-6);
		background: var(--bz-bg-raised);
	}

	.skeleton-line.title {
		width: calc(var(--bz-space-40) * 4);
		height: var(--bz-space-20);
	}

	.skeleton-line.meta-line {
		width: calc(var(--bz-space-40) * 5);
		height: var(--bz-space-14);
	}

	.skeleton-line.big-line {
		width: calc(var(--bz-space-40) * 6.5);
		height: var(--bz-space-28);
	}

	.skeleton-line.bar-line {
		height: var(--bz-bar-md);
	}

	.skeleton-line.legend-line {
		width: calc(var(--bz-space-40) * 8.5);
		height: var(--bz-space-14);
	}

	.skeleton-line.crumb-line {
		width: calc(var(--bz-space-28) * 5);
		height: var(--bz-space-32);
	}

	.skeleton-line.size-line {
		width: calc(var(--bz-space-22) * 10);
		height: var(--bz-space-24);
	}

	.skeleton-icicle {
		display: flex;
		flex-direction: column;
		gap: var(--bz-icicle-gap);
		padding: var(--bz-icicle-gap);
		border-radius: var(--bz-radius-12);
		background: var(--bz-bg-sunken);
	}

	.skeleton-row.r0 {
		height: var(--bz-icicle-row-0);
	}

	.skeleton-row.r1 {
		height: var(--bz-icicle-row-1);
		background: var(--bz-bg-surface);
	}

	.skeleton-row.r2 {
		width: 72%;
		height: var(--bz-icicle-row-2);
		background: var(--bz-bg-surface);
	}

	.skeleton-row.r3 {
		width: 48%;
		height: var(--bz-icicle-row-3);
		background: var(--bz-bg-surface);
	}
</style>
