<!--
  Analizando screen (add-scan-progress, RF-SCN-2..4, 7): docs/design-hifi/02-analizando.png and
  the mesas 02.1 (start), 02.2 (permission notices), 02.3 (list), 02.4 (cancelling),
  02.5 (unmounted) and 02.6 (Windows). `id` is the drive id (its mount point), URL-encoded.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Unplug from '@lucide/svelte/icons/unplug';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import {
		Breadcrumbs,
		Button,
		Dialog,
		Icon,
		Notice,
		PathBox,
		ProgressBar,
		SizeRow,
		StatTile
	} from '#lib/components/index.ts';
	import { driveName } from '#lib/drives/labels.ts';
	import { formatBytes, formatPercent } from '#lib/format/size.ts';
	import { formatCount, formatElapsed, formatRate } from '#lib/format/number.ts';
	import { i18n } from '#lib/i18n/index.svelte.ts';
	import { getBackend, type Backend, type Drive, type ScanEvent } from '#lib/ipc/index.ts';
	import { percentAnnouncement, phaseAnnouncement } from '#lib/scan/announce.ts';
	import { displayPath, isWindowsPath, truncateMiddle } from '#lib/scan/paths.ts';
	import {
		asStartScanError,
		initialView,
		percent,
		reduce,
		rejected,
		requestStop,
		walkedText,
		type ScanView
	} from '#lib/scan/progress.ts';
	import { filesPerSecond, remainingText } from '#lib/scan/rate.ts';
	import { rememberResult } from '#lib/scan/session.ts';
	import { problemTexts, skippedNotice, unreadableText, unreadableTitle } from '#lib/scan/texts.ts';

	/** How long «100 %» stays before opening the results (0 with reduced motion). */
	const DONE_PAUSE_MS = 400;
	/** Characters of the current path before it is cut in the middle. */
	const PATH_CHARS = 96;

	const driveId = $derived(page.params.id ?? '');

	let backend: Backend | undefined;
	/** The drive as listed, to name it in the active language; `undefined` until it is known. */
	let drive = $state<Drive | undefined>();
	const t = $derived(i18n.t);
	const language = $derived(i18n.language);
	const name = $derived(drive ? driveName(t, drive) : driveId);
	let home = $state<string | null>(null);
	let view = $state<ScanView>(initialView());
	/** What the user asked for: nothing yet, stop and go back, or stop and explore. */
	let intent = $state<'none' | 'cancel' | 'explore'>('none');
	let listOpen = $state(false);
	let announcement = $state('');
	let lastPercent = 0;
	let leaving = false;
	let errorSection: HTMLElement | undefined = $state();

	const pct = $derived(percent(view));
	const windows = $derived(isWindowsPath(view.root || driveId));
	const stopping = $derived(view.phase === 'stopping');
	const failed = $derived(view.phase === 'failed');
	const problem = $derived(view.problem ? problemTexts(t, view.problem, name) : null);
	const skipped = $derived(skippedNotice(t, windows));
	const unreadableHeading = $derived(unreadableTitle(t, language, view.unreadable));
	const largest = $derived(
		view.largest.map((folder) => ({
			path: folder.path,
			label: displayPath(folder.path, home),
			size: formatBytes(folder.bytes, language),
			fraction: view.largest[0].bytes > 0 ? folder.bytes / view.largest[0].bytes : 0,
			// The colour of its content type, as in the Explorer (RF-SCN-3, RF-EXP-3).
			color: `kind.${folder.kind}`
		}))
	);
	const stats = $derived([
		{ label: t.scan.files, value: formatCount(view.files, language) },
		{ label: t.scan.folders, value: formatCount(view.dirs, language) },
		{ label: t.scan.speed, value: formatRate(filesPerSecond(view.samples), language) },
		{ label: t.scan.time, value: formatElapsed(view.elapsedMs) }
	]);
	const hiddenUnreadable = $derived(Math.max(0, view.unreadable - view.unreadablePaths.length));

	function announce(text: string | null) {
		if (text) announcement = text;
	}

	function reducedMotion(): boolean {
		return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	}

	function leave(to: 'drives' | 'results') {
		leaving = true;
		if (to === 'drives') {
			goto(resolve('/'));
		} else if (view.scanId !== null) {
			goto(resolve('/explore/[scanId]', { scanId: String(view.scanId) }));
		}
	}

	function onFinished() {
		if (view.scanId === null) return;
		if (intent === 'cancel') {
			backend?.closeScan(view.scanId);
			leave('drives');
			return;
		}
		rememberResult({
			scanId: view.scanId,
			drive: name,
			complete: view.complete,
			bytes: view.bytes,
			files: view.files,
			dirs: view.dirs,
			unreadable: view.unreadable
		});
		if (intent === 'explore' || reducedMotion()) leave('results');
		else setTimeout(() => !leaving && leave('results'), DONE_PAUSE_MS);
	}

	function onEvent(event: ScanEvent) {
		if (leaving) return;
		const before = view.phase;
		view = reduce(view, event);
		const next = percent(view);
		announce(percentAnnouncement(language, lastPercent, next));
		lastPercent = next;
		if (view.phase !== before) {
			announce(phaseAnnouncement(t, view.phase, name, view.complete));
			if (view.phase === 'finished') onFinished();
			if (view.phase === 'failed')
				queueMicrotask(() => errorSection?.querySelector('button')?.focus());
		}
	}

	function stop(next: 'cancel' | 'explore') {
		if (view.phase !== 'starting' && view.phase !== 'running') return;
		intent = next;
		view = requestStop(view);
		announce(phaseAnnouncement(t, 'stopping', name));
		if (view.scanId !== null) backend?.cancelScan(view.scanId);
	}

	function backToDrives() {
		if (view.phase === 'starting' || view.phase === 'running') stop('cancel');
		else if (view.phase !== 'stopping') leave('drives');
	}

	onMount(() => {
		let gone = false;
		(async () => {
			backend = await getBackend();
			const [drives, info] = await Promise.all([
				backend.listDrives().catch(() => []),
				backend.appInfo().catch(() => null)
			]);
			if (gone) return;
			home = info?.homeDir ?? null;
			drive = drives.find((d) => d.id === driveId);
			view = initialView(drive?.mountPoint ?? driveId, drive?.space?.usedBytes ?? 0);
			try {
				const scanId = await backend.startScan(driveId, onEvent);
				if (gone) {
					backend.closeScan(scanId);
					return;
				}
				view = { ...view, scanId };
				// «Cancelar» pressed before the id arrived.
				if (view.phase === 'stopping') backend.cancelScan(scanId);
			} catch (error) {
				view = rejected(view, asStartScanError(error));
				announce(phaseAnnouncement(t, 'failed', name));
				queueMicrotask(() => errorSection?.querySelector('button')?.focus());
			}
		})();
		return () => {
			gone = true;
			// Leaving by other means (history, closing the route): stop it without keeping it.
			const unfinished = view.phase === 'starting' || view.phase === 'running';
			if (!leaving && unfinished && view.scanId !== null) backend?.closeScan(view.scanId);
		};
	});
</script>

<main class="screen" data-phase={view.phase}>
	<header class="header">
		<Breadcrumbs
			label={t.common.breadcrumbs}
			items={[
				{ id: 'drives', label: t.common.drives },
				{ id: 'drive', label: name }
			]}
			onselect={backToDrives}
		/>
		{#if !failed}
			<div class="actions">
				<Button
					loading={stopping && intent === 'cancel'}
					disabled={stopping && intent !== 'cancel'}
					onclick={() => stop('cancel')}
				>
					{t.scan.cancel}
				</Button>
				<Button
					variant="primary"
					loading={stopping && intent === 'explore'}
					disabled={stopping && intent !== 'explore'}
					onclick={() => stop('explore')}
				>
					{t.scan.explorePartial}
				</Button>
			</div>
		{/if}
	</header>

	{#if failed && problem}
		<section class="card error" role="alert" data-testid="scan-error" bind:this={errorSection}>
			<div class="error-icon">
				<Icon icon={view.problem?.reason === 'unmounted' ? Unplug : CircleAlert} size="22" />
			</div>
			<div class="error-text">
				<h1 class="error-title">{problem.title}</h1>
				<p class="error-body">{problem.text}</p>
				{#if problem.detail}
					<p class="error-detail bz-mono">{problem.detail}</p>
				{/if}
			</div>
			<Button onclick={() => leave('drives')}>{t.common.backToDrives}</Button>
		</section>
	{:else}
		<section class="card progress" aria-labelledby="scan-title" data-testid="scan-progress">
			<div class="title-row">
				<h1 id="scan-title" class="title">
					{stopping ? t.scan.cancelling : t.scan.scanning(name)}
				</h1>
				<span class="percent bz-mono" class:muted={stopping} data-testid="scan-percent">
					{formatPercent(pct / 100, language)}
				</span>
			</div>
			<ProgressBar value={pct} label={t.scan.progressLabel} paused={stopping} />
			<div class="meta">
				<span data-testid="scan-walked">{walkedText(t, language, view)}</span>
				<span data-testid="scan-eta">
					{stopping ? t.scan.finishingReads : remainingText(t, view)}
				</span>
			</div>
			<PathBox
				data-testid="scan-path"
				label={t.scan.reading}
				path={view.currentPath}
				text={truncateMiddle(view.currentPath, PATH_CHARS)}
			/>
		</section>

		<section class="stats" aria-label={t.scan.stats}>
			{#each stats as stat (stat.label)}
				<StatTile label={stat.label} value={stat.value} />
			{/each}
		</section>

		<div class="lower">
			<section class="card largest" aria-labelledby="largest-title" data-testid="scan-largest">
				<div class="section-head">
					<h2 id="largest-title" class="section-title">{t.scan.largestTitle}</h2>
					<span class="hint">{t.scan.largestHint}</span>
				</div>
				{#if largest.length > 0}
					<ol class="rows">
						{#each largest as folder (folder.path)}
							<li>
								<SizeRow
									label={folder.label}
									fullLabel={folder.path}
									size={folder.size}
									fraction={folder.fraction}
									color={folder.color}
								/>
							</li>
						{/each}
					</ol>
				{:else}
					<p class="waiting">{t.scan.largestWaiting}</p>
				{/if}
			</section>

			<section class="card notices" aria-labelledby="notices-title" data-testid="scan-notices">
				<h2 id="notices-title" class="section-title">{t.scan.notices}</h2>
				{#if view.unreadable > 0}
					<Notice
						data-testid="notice-unreadable"
						title={unreadableHeading}
						actionLabel={t.scan.showList}
						onaction={() => (listOpen = true)}
					>
						{unreadableText(t, windows)}
					</Notice>
				{/if}
				<Notice variant="info" title={skipped.title}>{skipped.text}</Notice>
			</section>
		</div>
	{/if}

	<div class="visually-hidden" aria-live="polite" data-testid="scan-announcer">{announcement}</div>
</main>

<Dialog
	bind:open={listOpen}
	size="sm"
	title={unreadableHeading}
	description={t.scan.unreadableListDescription}
	initialFocus="[data-close]"
	onclose={() => (listOpen = false)}
>
	<!-- Focusable so the list can be scrolled with the keyboard. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<ul
		class="unreadable bz-mono"
		data-testid="unreadable-list"
		tabindex="0"
		aria-label={t.scan.unreadableListLabel}
	>
		{#each view.unreadablePaths as path (path)}
			<li title={path}>{displayPath(path, home)}</li>
		{/each}
	</ul>
	{#if hiddenUnreadable > 0}
		<p class="more">{t.scan.andMore(formatCount(hiddenUnreadable, language))}</p>
	{/if}
	{#snippet actions()}
		<Button data-close onclick={() => (listOpen = false)}>{t.common.close}</Button>
	{/snippet}
</Dialog>

<style>
	.screen {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-28);
		min-height: 100vh;
		box-sizing: border-box;
		padding: var(--bz-space-32) var(--bz-space-48) var(--bz-space-48);
	}

	.header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--bz-space-16);
		min-height: var(--bz-target-min);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--bz-space-10);
	}

	.card {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-14);
		padding: var(--bz-space-24);
		border-radius: var(--bz-radius-16);
		background: var(--bz-bg-surface);
		border: var(--bz-stroke-1) solid var(--bz-border);
	}

	.progress {
		padding: var(--bz-space-28);
	}

	.title-row {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--bz-space-12);
	}

	.title {
		margin: 0;
		font-size: var(--bz-type-size-26);
		font-weight: var(--bz-type-weight-bold);
		letter-spacing: var(--bz-type-tracking-tight);
	}

	.percent {
		font-size: var(--bz-type-size-40);
		font-weight: var(--bz-type-weight-bold);
		letter-spacing: var(--bz-type-tracking-tighter);
		color: var(--bz-accent);
	}

	.percent.muted {
		color: var(--bz-text-secondary);
	}

	.meta {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--bz-space-8);
		font-size: var(--bz-type-size-13);
		color: var(--bz-text-secondary);
	}

	.stats {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(calc(var(--bz-space-40) * 5), 1fr));
		gap: var(--bz-space-12);
	}

	.lower {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: var(--bz-space-20);
	}

	.largest {
		flex: 999 1 calc(var(--bz-space-40) * 14);
		min-width: 0;
	}

	.notices {
		flex: 1 1 calc(var(--bz-space-40) * 8);
	}

	.section-head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--bz-space-12);
	}

	.section-title {
		margin: 0;
		font-size: var(--bz-type-size-16);
		font-weight: var(--bz-type-weight-semibold);
	}

	.hint,
	.waiting,
	.more {
		font-size: var(--bz-type-size-13);
		color: var(--bz-text-secondary);
	}

	.waiting {
		margin: 0;
		padding: var(--bz-space-24) 0;
		font-size: var(--bz-type-size-14);
	}

	.rows {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-12);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.error {
		flex-direction: row;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--bz-space-16) var(--bz-space-20);
		padding: var(--bz-space-28);
	}

	.error-icon {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: var(--bz-tile-md);
		height: var(--bz-tile-md);
		border-radius: var(--bz-radius-10);
		background: var(--bz-danger-icon-surface);
		color: var(--bz-danger);
	}

	.error-text {
		display: flex;
		flex: 999 1 calc(var(--bz-space-40) * 10);
		flex-direction: column;
		gap: var(--bz-space-6);
		min-width: 0;
	}

	.error-title {
		margin: 0;
		font-size: var(--bz-type-size-22);
		font-weight: var(--bz-type-weight-bold);
		letter-spacing: var(--bz-type-tracking-snug);
	}

	.error-body {
		margin: 0;
		font-size: var(--bz-type-size-14);
		line-height: var(--bz-type-line-height-snug);
		color: var(--bz-text-secondary);
	}

	/* The OS's technical message, untranslated (add-i18n-foundation, D6). */
	.error-detail {
		margin: 0;
		font-size: var(--bz-type-size-13);
		color: var(--bz-text-secondary);
		overflow-wrap: anywhere;
	}

	.unreadable {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-8);
		max-height: var(--bz-dialog-list-max);
		margin: 0;
		padding: var(--bz-space-12) var(--bz-space-16);
		overflow-y: auto;
		list-style: none;
		border-radius: var(--bz-radius-10);
		background: var(--bz-bg-code);
		font-size: var(--bz-type-size-13);
		color: var(--bz-text-body);
	}

	.unreadable li {
		flex: none;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.more {
		margin: 0;
	}

	.visually-hidden {
		position: absolute;
		width: var(--bz-stroke-1);
		height: var(--bz-stroke-1);
		margin: 0;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
