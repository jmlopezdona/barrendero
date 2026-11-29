<!--
  The page GitHub Pages shows for an address it does not have. Its language is unknown, so it says
  it in both, each part marked with its own `lang` (RF-WEB-1).
-->
<script lang="ts">
	import { resolve } from '$app/paths';

	import logo from '../../../../src-tauri/icons/source.svg';
	import { LANGS, messages } from '#lib/i18n/index.ts';

	const root = resolve('/');
</script>

<svelte:head>
	<title>Barrendero · 404</title>
	<meta name="robots" content="noindex" />
	<link rel="icon" type="image/svg+xml" href={logo} />
</svelte:head>

<main class="not-found">
	<img src={logo} alt="" width="64" height="64" />
	{#each LANGS as lang (lang)}
		{@const t = messages[lang]}
		<section {lang}>
			<h1>{t.notFound.title}</h1>
			<p>{t.notFound.text}</p>
			<a href="{root}{lang}/">{t.notFound.back}</a>
		</section>
	{/each}
</main>

<style>
	.not-found {
		display: grid;
		place-content: center;
		justify-items: center;
		gap: var(--bz-space-32);
		min-height: 100vh;
		padding: var(--site-gutter);
		text-align: center;
	}

	img {
		width: var(--bz-space-56);
		height: var(--bz-space-56);
	}

	section {
		display: grid;
		gap: var(--bz-space-8);
	}

	h1 {
		font-size: var(--bz-type-size-28);
	}

	p {
		color: var(--bz-text-secondary);
	}

	a {
		color: var(--bz-accent);
	}
</style>
