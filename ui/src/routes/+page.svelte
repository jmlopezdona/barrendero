<!--
  PROVISIONAL screen (setup-project-skeleton, design D10). It only proves the
  core → command → generated types → UI path, styled with the design tokens
  (add-design-tokens). It is replaced by the Drives screen in change 1.1 (add-drive-listing).
-->
<script lang="ts">
	import { getBackend, type AppInfo } from '#lib/ipc/index.ts';

	let info = $state<AppInfo | undefined>();
	let error = $state<string | undefined>();

	$effect(() => {
		getBackend()
			.then((b) => b.appInfo())
			.then((result) => (info = result))
			.catch((e: unknown) => (error = String(e)));
	});
</script>

<main>
	<h1 class="bz-type-title-1">Barrendero</h1>
	{#if info}
		<p class="bz-type-mono-sm secondary" data-testid="app-info">
			v{info.version} · {info.os}/{info.arch}
		</p>
	{:else if error}
		<p class="bz-type-body danger" role="alert">
			No se pudo obtener la información de la app: {error}
		</p>
	{:else}
		<p class="bz-type-body secondary">Cargando…</p>
	{/if}
</main>

<style>
	main {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-8);
		padding: var(--bz-space-32);
	}

	h1,
	p {
		margin: 0;
	}

	.secondary {
		color: var(--bz-text-secondary);
	}

	.danger {
		color: var(--bz-danger);
	}
</style>
