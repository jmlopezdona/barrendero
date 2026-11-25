<!--
  Drives screen (add-drive-listing, RF-DRV-1..4): docs/design-hifi/01-unidades-*.png and the mesas
  01.1 (loading), 01.2 (error), 01.3 (one drive), 01.4 (disconnected) and 01.5 (no response).
  The permissions banner of the captures arrives with add-permissions-onboarding (3.2).
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Brush from '@lucide/svelte/icons/brush';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import HardDrive from '@lucide/svelte/icons/hard-drive';
	import { Button, DriveCard, Icon, Skeleton, Toast } from '#lib/components/index.ts';
	import { tokens } from '#lib/design/tokens.ts';
	import { driveCard } from '#lib/drives/card.ts';
	import { driveChanges } from '#lib/drives/changes.ts';
	import { getBackend, type Drive } from '#lib/ipc/index.ts';

	type Screen =
		| { status: 'loading' }
		| { status: 'error'; reason: string }
		| { status: 'ready'; drives: Drive[] };

	const NO_DRIVES = 'El sistema no ha informado de ninguna unidad.';

	let screen = $state<Screen>({ status: 'loading' });
	let notice = $state<{ title: string; detail: string } | undefined>();
	let noticeTimer: ReturnType<typeof setTimeout> | undefined;

	const cards = $derived(screen.status === 'ready' ? screen.drives.map((d) => driveCard(d)) : []);

	function show(drives: Drive[]): Screen {
		return drives.length > 0 ? { status: 'ready', drives } : { status: 'error', reason: NO_DRIVES };
	}

	async function load() {
		screen = { status: 'loading' };
		try {
			screen = show(await (await getBackend()).listDrives());
		} catch (error) {
			screen = { status: 'error', reason: error instanceof Error ? error.message : String(error) };
		}
	}

	function onDrivesChanged(next: Drive[]) {
		const before = screen.status === 'ready' ? screen.drives : undefined;
		// Before the first list arrives there is nothing to compare with: just show it.
		if (screen.status === 'loading') return;
		screen = show(next);
		const changes = before ? driveChanges(before, next) : [];
		if (changes.length === 0) return;
		const last = changes.at(-1)!;
		notice = {
			title: changes.map((c) => c.message).join(' · '),
			detail:
				last.kind === 'connected'
					? 'Ya aparece en la lista de unidades.'
					: 'Ya no aparece en la lista de unidades.'
		};
		clearTimeout(noticeTimer);
		noticeTimer = setTimeout(() => (notice = undefined), tokens.motion.toast.duration);
	}

	onMount(() => {
		let unlisten: (() => void) | undefined;
		let gone = false;
		load();
		getBackend()
			.then((backend) => backend.onDrivesChanged(onDrivesChanged))
			.then((stop) => (gone ? stop() : (unlisten = stop)));
		return () => {
			gone = true;
			unlisten?.();
			clearTimeout(noticeTimer);
		};
	});

	function analyze(id: string) {
		// `resolve` rejects a `/` at the start of a parameter and does not encode it: mount points
		// (`/`, `/Volumes/X`, `C:\`) travel URL-encoded and come back decoded in `page.params.id`.
		goto(resolve('/scan/[id]', { id: encodeURIComponent(id) }));
	}
</script>

<main class="screen">
	<header class="header">
		<div class="logo"><Icon icon={Brush} size="24" /></div>
		<div class="titles">
			<h1 class="title">Barrendero</h1>
			<p class="subtitle">Elige una unidad para ver qué carpetas ocupan el espacio</p>
		</div>
	</header>

	<section
		class="drives"
		aria-labelledby="drives-heading"
		aria-busy={screen.status === 'loading'}
		data-testid="drives"
	>
		<h2 id="drives-heading" class="bz-type-overline secondary">Unidades</h2>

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
					<strong class="error-title">No se pudieron leer las unidades</strong>
					<span class="error-reason bz-mono">{screen.reason}</span>
				</div>
				<Button onclick={load}>Reintentar</Button>
			</div>
		{:else}
			<ul class="grid" data-testid="drive-list">
				{#each cards as card (card.id)}
					<li>
						{#if card.unresponsive}
							<DriveCard name={card.name} subtitle={card.subtitle} status={card.status}>
								{#snippet actions()}
									<Button variant="primary" disabled aria-label={card.analyzeLabel}>
										Analizar
									</Button>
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
										Analizar
									</Button>
								{/snippet}
							</DriveCard>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<p class="footnote">
		Los porcentajes vienen del sistema de ficheros y se muestran al instante; el análisis de
		carpetas empieza solo cuando pulsas «Analizar».
	</p>

	<div class="notice" data-testid="drive-notice" aria-live="polite">
		{#if notice}
			<Toast variant="info" icon={HardDrive} title={notice.title}>{notice.detail}</Toast>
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
