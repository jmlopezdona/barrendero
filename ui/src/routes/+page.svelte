<!--
  Drives screen (add-drive-listing, RF-DRV-1..4): docs/design-hifi/01-unidades-*.png and the mesas
  01.1 (loading), 01.2 (error), 01.3 (one drive), 01.4 (disconnected) and 01.5 (no response).
  Full Disk Access banner (add-permissions-onboarding, RF-PER-1): macOS only, without the
  permission; mesas 01-unidades-macos, 01.10 (ask) and 01.11 (reopen).
  Saved scans (add-scan-cache, RF-DRV-5): «Analizado hace…» and «Ver último análisis», the mesas
  01.6 (opening), 01.7 (could not open), 01.8 (one partial) and 01.9 (Windows).
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import MagicBroom from '#lib/icons/MagicBroom.svelte';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import HardDrive from '@lucide/svelte/icons/hard-drive';
	import Settings from '@lucide/svelte/icons/settings';
	import X from '@lucide/svelte/icons/x';
	import {
		Banner,
		Button,
		DriveCard,
		Icon,
		IconButton,
		Skeleton,
		Toast
	} from '#lib/components/index.ts';
	import { tokens } from '#lib/design/tokens.ts';
	import { driveCard, type DriveCardModel } from '#lib/drives/card.ts';
	import { driveChanges } from '#lib/drives/changes.ts';
	import { i18n } from '#lib/i18n/index.svelte.ts';
	import { settingsDialog } from '#lib/settings/state.svelte.ts';
	import {
		getBackend,
		type Drive,
		type OpenSavedScanError,
		type PermissionStatus,
		type SavedScan
	} from '#lib/ipc/index.ts';
	import { bannerState, dismiss, isDismissed } from '#lib/permissions/banner.ts';

	/**
	 * `detail` is the OS's technical message, shown untranslated; `null` when the system listed
	 * no drives (the text then comes from the dictionary).
	 */
	type Screen =
		| { status: 'loading' }
		| { status: 'error'; detail: string | null }
		| { status: 'ready'; drives: Drive[] };

	let screen = $state<Screen>({ status: 'loading' });
	/** The two lists of the last change announced; the toast is written from them. */
	let notice = $state<{ before: Drive[]; after: Drive[] } | undefined>();
	let noticeTimer: ReturnType<typeof setTimeout> | undefined;

	/** The saved scan of each drive (add-scan-cache), by drive id. */
	let saved = $state<Map<string, SavedScan>>(new Map());
	/** To measure the age of the saved scans; refreshed every minute. */
	let now = $state(Date.now());
	/** The drive whose saved scan is being opened: the other «Ver último análisis» wait. */
	let opening = $state<string | undefined>();
	/** Why the saved scan of a drive could not be opened; stays until closed. */
	let openError = $state<{ name: string; code: OpenSavedScanError['code'] } | undefined>();

	/** The permissions of the process (add-permissions-onboarding); `null` until known. */
	let permissions = $state<PermissionStatus | null>(null);
	/** «Ahora no» was pressed, on this launch or an earlier one. */
	let dismissed = $state(isDismissed());
	/** System Settings was opened from the banner. */
	let settingsOpened = $state(false);
	/** A short notice about the permission: granted meanwhile, or System Settings did not open. */
	let permissionNotice = $state<'granted' | 'settingsFailed' | undefined>();
	let permissionTimer: ReturnType<typeof setTimeout> | undefined;
	let title = $state<HTMLHeadingElement>();

	const t = $derived(i18n.t);
	const banner = $derived(bannerState(permissions, dismissed, settingsOpened));
	const cards = $derived(
		screen.status === 'ready'
			? screen.drives.map((d) => driveCard(t, i18n.language, d, saved.get(d.id), now))
			: []
	);
	/** Rebuilt from the drives, so the toast follows the active language. */
	const toast = $derived.by(() => {
		if (!notice) return undefined;
		const changes = driveChanges(t, notice.before, notice.after);
		const last = changes.at(-1);
		if (!last) return undefined;
		return {
			title: changes.map((c) => c.message).join(' · '),
			detail: last.kind === 'connected' ? t.drives.connectedDetail : t.drives.disconnectedDetail
		};
	});

	function show(drives: Drive[]): Screen {
		return drives.length > 0 ? { status: 'ready', drives } : { status: 'error', detail: null };
	}

	async function load() {
		screen = { status: 'loading' };
		try {
			screen = show(await (await getBackend()).listDrives());
			await loadSaved();
		} catch (error) {
			screen = { status: 'error', detail: error instanceof Error ? error.message : String(error) };
		}
	}

	/** The saved scans; without them every card says «Sin analizar». */
	async function loadSaved() {
		try {
			const list = await (await getBackend()).listSavedScans();
			saved = new Map(list.map((s) => [s.driveId, s]));
			now = Date.now();
		} catch {
			saved = new Map();
		}
	}

	function onDrivesChanged(next: Drive[]) {
		const before = screen.status === 'ready' ? screen.drives : undefined;
		// Before the first list arrives there is nothing to compare with: just show it.
		if (screen.status === 'loading') return;
		screen = show(next);
		loadSaved();
		if (!before || driveChanges(t, before, next).length === 0) return;
		notice = { before, after: next };
		clearTimeout(noticeTimer);
		noticeTimer = setTimeout(() => (notice = undefined), tokens.motion.toast.duration);
	}

	function notifyPermission(kind: 'granted' | 'settingsFailed') {
		permissionNotice = kind;
		clearTimeout(permissionTimer);
		permissionTimer = setTimeout(
			() => (permissionNotice = undefined),
			tokens.motion.toast.duration
		);
	}

	/** Asks the backend again; announces a Full Disk Access granted meanwhile. */
	async function checkPermissions() {
		try {
			const next = await (await getBackend()).checkPermissions();
			const wasMissing = permissions?.os === 'macos' && permissions.fullDiskAccess === 'missing';
			if (wasMissing && next.os === 'macos' && next.fullDiskAccess === 'granted') {
				notifyPermission('granted');
			}
			permissions = next;
		} catch {
			// Without an answer there is nothing to offer.
		}
	}

	async function openSettings() {
		try {
			await (await getBackend()).openPermissionSettings();
			settingsOpened = true;
		} catch {
			notifyPermission('settingsFailed');
		}
	}

	/** «Ahora no»: hidden for good, and the focus goes to the title, not to the void. */
	function notNow() {
		dismiss();
		dismissed = true;
		title?.focus();
	}

	async function reopen() {
		await (await getBackend()).restartApp();
	}

	onMount(() => {
		let unlisten: (() => void) | undefined;
		let gone = false;
		load();
		checkPermissions();
		// Back from System Settings: the permission may have been granted (RF-PER-1).
		const recheck = () => {
			if (document.visibilityState === 'visible') checkPermissions();
		};
		window.addEventListener('focus', recheck);
		document.addEventListener('visibilitychange', recheck);
		const clock = setInterval(() => (now = Date.now()), 60_000);
		getBackend()
			.then((backend) => backend.onDrivesChanged(onDrivesChanged))
			.then((stop) => (gone ? stop() : (unlisten = stop)));
		return () => {
			gone = true;
			unlisten?.();
			clearTimeout(noticeTimer);
			clearTimeout(permissionTimer);
			clearInterval(clock);
			window.removeEventListener('focus', recheck);
			document.removeEventListener('visibilitychange', recheck);
		};
	});

	function analyze(id: string) {
		// `resolve` rejects a `/` at the start of a parameter and does not encode it: mount points
		// (`/`, `/Volumes/X`, `C:\`) travel URL-encoded and come back decoded in `page.params.id`.
		goto(resolve('/scan/[id]', { id: encodeURIComponent(id) }));
	}

	/** Opens the saved scan of a drive in the Explorer, without scanning (RF-CCH-1). */
	async function viewLast(id: string, name: string) {
		if (opening) return;
		opening = id;
		openError = undefined;
		try {
			const scanId = await (await getBackend()).openSavedScan(id);
			await goto(resolve('/explore/[scanId]', { scanId: String(scanId) }));
		} catch (error) {
			const code = (error as OpenSavedScanError | undefined)?.code ?? 'noSavedScan';
			openError = { name, code };
			await loadSaved();
		} finally {
			opening = undefined;
		}
	}
</script>

{#snippet viewLastButton(card: DriveCardModel)}
	{#if card.hasSaved}
		<Button
			aria-label={card.viewLastLabel}
			loading={opening === card.id}
			disabled={opening !== undefined && opening !== card.id}
			onclick={() => viewLast(card.id, card.name)}
		>
			{t.drives.viewLastScan}
		</Button>
	{/if}
{/snippet}

<main class="screen">
	<header class="header">
		<div class="logo"><Icon icon={MagicBroom} size="24" /></div>
		<div class="titles">
			<h1 class="title" tabindex="-1" bind:this={title}>{t.common.appName}</h1>
			<p class="subtitle">{t.drives.subtitle}</p>
		</div>
		<span class="header-end">
			<IconButton
				icon={Settings}
				label={t.settings.title}
				title={t.settings.title}
				variant="outline"
				size="default"
				aria-haspopup="dialog"
				data-testid="open-settings"
				onclick={() => settingsDialog.show()}
			/>
		</span>
	</header>

	{#if banner !== 'hidden'}
		<div data-testid="permission-banner">
			<Banner title={t.permissions.bannerTitle}>
				{banner === 'reopen' ? t.permissions.reopenText : t.permissions.bannerText}
				{#snippet action()}
					{#if banner === 'reopen'}
						<Button tone="accent" onclick={reopen}>{t.permissions.reopen}</Button>
						<Button variant="ghost" onclick={openSettings}>{t.permissions.openSettings}</Button>
					{:else}
						<Button tone="accent" onclick={openSettings}>{t.permissions.openSettings}</Button>
					{/if}
					<Button variant="ghost" onclick={notNow}>{t.permissions.notNow}</Button>
				{/snippet}
			</Banner>
		</div>
	{/if}

	<section
		class="drives"
		aria-labelledby="drives-heading"
		aria-busy={screen.status === 'loading'}
		data-testid="drives"
	>
		<h2 id="drives-heading" class="bz-type-overline secondary">{t.common.drives}</h2>

		{#if screen.status === 'loading'}
			<div class="grid">
				<Skeleton />
				<Skeleton />
				<Skeleton />
			</div>
		{:else if screen.status === 'error'}
			<div class="error" role="alert">
				<div class="error-icon"><Icon icon={CircleAlert} size="22" /></div>
				<div class="error-text">
					<strong class="error-title">{t.drives.loadErrorTitle}</strong>
					{#if screen.detail === null}
						<span class="error-reason">{t.drives.noDrives}</span>
					{:else}
						<span class="error-reason bz-mono">{screen.detail}</span>
					{/if}
				</div>
				<Button onclick={load}>{t.common.retry}</Button>
			</div>
		{:else}
			<ul class="grid" data-testid="drive-list">
				{#each cards as card (card.id)}
					<li>
						{#if card.unresponsive}
							<DriveCard
								name={card.name}
								subtitle={card.subtitle}
								status={card.status}
								unresponsiveText={t.drives.unresponsive}
								noSpaceText={t.drives.noSpaceData}
							>
								{#snippet actions()}
									<Button variant="primary" disabled aria-label={card.analyzeLabel}>
										{t.drives.analyze}
									</Button>
									{@render viewLastButton(card)}
								{/snippet}
							</DriveCard>
						{:else}
							<DriveCard
								name={card.name}
								subtitle={card.subtitle}
								status={card.status}
								usage={card.usage}
								percent={card.percent}
								usedOfTotal={card.usedOfTotal}
								freeLabel={card.freeLabel}
								barLabel={card.barLabel}
								warning={card.warning}
							>
								{#snippet actions()}
									<Button
										variant="primary"
										aria-label={card.analyzeLabel}
										onclick={() => analyze(card.id)}
									>
										{t.drives.analyze}
									</Button>
									{@render viewLastButton(card)}
								{/snippet}
							</DriveCard>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<p class="footnote">{t.drives.footnote}</p>

	<div class="notice" data-testid="drive-notice" aria-live="polite">
		{#if openError}
			<Toast variant="error" title={t.drives.openErrorTitle(openError.name)}>
				{t.drives.openError[openError.code]}
				{#snippet actions()}
					<IconButton
						icon={X}
						label={t.explore.closeNotice}
						onclick={() => (openError = undefined)}
					/>
				{/snippet}
			</Toast>
		{:else if permissionNotice === 'settingsFailed'}
			<Toast variant="error" title={t.permissions.settingsFailed} />
		{:else if permissionNotice === 'granted'}
			<Toast variant="success" title={t.permissions.granted} />
		{:else if toast}
			<Toast variant="info" icon={HardDrive} title={toast.title}>{toast.detail}</Toast>
		{/if}
	</div>
</main>

<style>
	.screen {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-32);
		min-height: 100vh;
		box-sizing: border-box;
		padding: var(--bz-space-40) var(--bz-space-48) var(--bz-space-56);
	}

	.header {
		display: flex;
		align-items: center;
		gap: var(--bz-space-14);
	}

	.header-end {
		margin-left: auto;
	}

	.logo {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: var(--bz-tile-md);
		height: var(--bz-tile-md);
		border-radius: var(--bz-radius-12);
		background: var(--bz-accent);
		color: var(--bz-text-inverse);
	}

	.titles {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-2);
	}

	.title {
		margin: 0;
		font-size: var(--bz-type-size-22);
		font-weight: var(--bz-type-weight-bold);
		line-height: var(--bz-type-line-height-tight);
		letter-spacing: var(--bz-type-tracking-snug);
	}

	.subtitle {
		margin: 0;
		color: var(--bz-text-secondary);
		font-size: var(--bz-type-size-14);
	}

	.drives {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-16);
	}

	.drives h2 {
		margin: 0;
	}

	.secondary {
		color: var(--bz-text-secondary);
	}

	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(var(--bz-card-drive-min), 1fr));
		gap: var(--bz-space-16);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.grid > li {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.grid > li > :global(*) {
		flex: 1;
	}

	.error {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--bz-space-16) var(--bz-space-20);
		padding: var(--bz-space-22);
		border-radius: var(--bz-radius-14);
		background: var(--bz-bg-surface);
		border: var(--bz-stroke-1) solid var(--bz-border);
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
		flex: 999 1 0;
		flex-direction: column;
		gap: var(--bz-space-4);
		min-width: 0;
	}

	.error-title {
		font-size: var(--bz-type-size-17);
		font-weight: var(--bz-type-weight-semibold);
	}

	.error-reason {
		color: var(--bz-text-secondary);
		font-size: var(--bz-type-size-13);
	}

	.footnote {
		margin: 0;
		color: var(--bz-text-secondary);
		font-size: var(--bz-type-size-13);
	}

	.notice {
		position: fixed;
		left: var(--bz-space-48);
		bottom: var(--bz-space-32);
	}
</style>
