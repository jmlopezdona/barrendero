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
	import { getBackend } from '#lib/ipc/index.ts';
	import { forgetResult, scanResult } from '#lib/scan/session.ts';

	const scanId = $derived(Number(page.params.scanId));
	const result = $derived(Number.isInteger(scanId) ? scanResult(scanId) : undefined);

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
				{result.complete ? 'Análisis completo' : 'Resultados parciales'}
			</Badge>
		</header>
		<p class="secondary">
			{result.complete
				? 'El explorador de carpetas llegará en una próxima versión.'
				: 'El análisis se detuvo antes de terminar: los tamaños cuentan solo lo recorrido. El explorador de carpetas llegará en una próxima versión.'}
		</p>
		<section class="stats" aria-label="Resumen del análisis" data-testid="results-summary">
			<StatTile label="Tamaño total" value={formatBytes(result.bytes)} />
			<StatTile label="Ficheros" value={formatCount(result.files)} />
			<StatTile label="Carpetas" value={formatCount(result.dirs)} />
			<StatTile label="Sin permiso de lectura" value={formatCount(result.unreadable)} />
		</section>
	{:else}
		<h1 class="title">No hay ningún análisis abierto</h1>
		<p class="secondary">Vuelve a Unidades y analiza una unidad.</p>
	{/if}
	<div>
		<Button onclick={back}>
			<Icon icon={ArrowLeft} size="18" />
			Volver a Unidades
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
