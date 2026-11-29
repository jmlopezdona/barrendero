<script lang="ts">
	import { resolve } from '$app/paths';

	import { messages } from '#lib/i18n/index.ts';
	import { rootScriptTag } from '#lib/inline.ts';

	// The root has no language of its own (D4): it goes to the visitor's one at once, and without
	// JavaScript it offers both.
	const root = resolve('/');
	const script = rootScriptTag(root);
</script>

<svelte:head>
	<title>Barrendero</title>
	<meta name="description" content={messages.en.meta.description} />
	<link rel="alternate" hreflang="es" href="{root}es/" />
	<link rel="alternate" hreflang="en" href="{root}en/" />
	<link rel="alternate" hreflang="x-default" href={root} />
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- built from a tested pure function -->
	{@html script}
</svelte:head>

<main class="root">
	<h1>Barrendero</h1>
	<ul>
		<li><a href="{root}es/" hreflang="es" lang="es">Español</a></li>
		<li><a href="{root}en/" hreflang="en" lang="en">English</a></li>
	</ul>
</main>

<style>
	.root {
		display: grid;
		place-content: center;
		gap: var(--bz-space-16);
		min-height: 100vh;
		text-align: center;
	}

	ul {
		display: flex;
		gap: var(--bz-space-24);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	a {
		color: var(--bz-accent);
	}
</style>
