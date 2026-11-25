<!--
  PROVISIONAL screen (add-drive-listing, D7): where «Analizar» leads until the Analizando screen
  arrives with add-scan-progress (1.3). `id` is the drive id (its mount point), URL-encoded.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import { Button, Icon } from '#lib/components/index.ts';
	import { driveName } from '#lib/drives/labels.ts';
	import { getBackend } from '#lib/ipc/index.ts';

	const id = $derived(page.params.id ?? '');
	let name = $state<string | null | undefined>();

	onMount(async () => {
		try {
			const drives = await (await getBackend()).listDrives();
			const drive = drives.find((d) => d.id === id);
			name = drive ? driveName(drive) : null;
		} catch {
			name = null;
		}
	});
</script>

<main class="screen">
	{#if name === undefined}
		<p class="secondary" aria-busy="true">Cargando…</p>
	{:else if name === null}
		<h1 class="title">La unidad ya no está conectada</h1>
		<p class="secondary">Vuelve a Unidades y elige otra.</p>
	{:else}
		<h1 class="title">Analizar {name}</h1>
		<p class="secondary">El análisis de carpetas llegará en una próxima versión.</p>
	{/if}
	<div>
		<Button onclick={() => goto(resolve('/'))}>
			<Icon icon={ArrowLeft} size="18" />
			Volver a Unidades
		</Button>
	</div>
</main>

<style>
	.screen {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-16);
		padding: var(--bz-space-40) var(--bz-space-48);
	}

	.title {
		margin: 0;
		font-size: var(--bz-type-size-22);
		font-weight: var(--bz-type-weight-bold);
	}

	.secondary {
		margin: 0;
		color: var(--bz-text-secondary);
		font-size: var(--bz-type-size-14);
	}
</style>
