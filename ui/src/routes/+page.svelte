<!--
  PROVISIONAL screen (setup-project-skeleton, design D10). It only proves the
  core → command → generated types → UI path. It does not follow the design tokens and is
  replaced by the Drives screen in change 1.1 (add-drive-listing).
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
	<h1>Barrendero</h1>
	{#if info}
		<p data-testid="app-info">v{info.version} · {info.os}/{info.arch}</p>
	{:else if error}
		<p role="alert">No se pudo obtener la información de la app: {error}</p>
	{:else}
		<p>Cargando…</p>
	{/if}
</main>

<style>
	/* Matches the dark window background (#111317) so the default text colour is readable. */
	:global(html) {
		color-scheme: dark;
	}

	main {
		font-family: system-ui, sans-serif;
		padding: 2rem;
	}
</style>
