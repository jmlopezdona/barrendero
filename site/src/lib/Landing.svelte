<!--
  The landing page of one language (add-public-site, RF-WEB-1..6). Every text comes from the
  dictionary of `lang` (D3); the only script is the inline one of src/lib/inline.ts (D1, D4, D6).
-->
<script lang="ts">
	import { asset } from '$app/paths';
	import Apple from '@lucide/svelte/icons/apple';
	import Coffee from '@lucide/svelte/icons/coffee';
	import Monitor from '@lucide/svelte/icons/monitor';
	import ShieldCheck from '@lucide/svelte/icons/shield-check';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	import logo from '../../../src-tauri/icons/source.svg';
	import Downloads from './components/Downloads.svelte';
	import Footer from './components/Footer.svelte';
	import Header from './components/Header.svelte';
	import { FEATURE_ICONS } from './components/icons.ts';
	import Shot from './components/Shot.svelte';
	import Showcase from './components/Showcase.svelte';
	import { messages, type Lang } from './i18n/index.ts';
	import { pageScriptTag } from './inline.ts';
	import { CLAUDE_CODE, KOFI, SITE_URL } from './project.ts';
	import { downloads } from './releases.ts';

	let { lang }: { lang: Lang } = $props();

	const t = $derived(messages[lang]);
	const aiText = $derived(t.ai.text.split('{claude}'));
	const script = pageScriptTag();
</script>

<svelte:head>
	<title>{t.meta.title}</title>
	<meta name="description" content={t.meta.description} />
	<link rel="canonical" href="{SITE_URL}/{lang}/" />
	<link rel="alternate" hreflang="es" href="{SITE_URL}/es/" />
	<link rel="alternate" hreflang="en" href="{SITE_URL}/en/" />
	<link rel="alternate" hreflang="x-default" href="{SITE_URL}/" />
	<link rel="icon" type="image/svg+xml" href={logo} />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Barrendero" />
	<meta property="og:title" content={t.meta.title} />
	<meta property="og:description" content={t.meta.description} />
	<meta property="og:url" content="{SITE_URL}/{lang}/" />
	<meta property="og:locale" content={t.locale} />
	<meta property="og:image" content="{SITE_URL}/shots/og-{lang}.png" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content={t.meta.ogAlt} />
	<meta name="twitter:card" content="summary_large_image" />
	<link
		rel="preload"
		as="image"
		href={asset(`shots/explorer-dark-${lang}.png`)}
		media="(prefers-color-scheme: dark)"
	/>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- built from tested pure functions -->
	{@html script}
</svelte:head>

<Header {t} />

<main id="main">
	<section class="hero" aria-labelledby="hero-title">
		<div class="glow" aria-hidden="true"></div>
		<div class="site-container hero-copy">
			<p class="eyebrow">{t.hero.eyebrow}</p>
			<h1 id="hero-title">{t.hero.title}</h1>
			<p class="lead">{t.hero.lead}</p>
			<Downloads {t} {downloads} />
			<a class="coffee-link" href={KOFI}>
				<Coffee size={16} strokeWidth={2} aria-hidden="true" />
				{t.hero.coffee}
			</a>
		</div>
		<div class="site-container hero-shot">
			<Shot name="explorer" {lang} alt={t.shots.explorer} hero />
		</div>
	</section>

	<section id="features" class="site-container features" aria-labelledby="features-title">
		<div class="heading site-reveal">
			<p class="kicker">{t.features.kicker}</p>
			<h2 id="features-title">{t.features.title}</h2>
		</div>
		<ul class="cards">
			{#each t.features.items as item (item.icon)}
				{@const Icon = FEATURE_ICONS[item.icon]}
				<li class="card site-reveal">
					<span class="icon" aria-hidden="true"><Icon size={20} strokeWidth={2} /></span>
					<h3>{item.title}</h3>
					<p>{item.text}</p>
				</li>
			{/each}
		</ul>
	</section>

	<Showcase
		id="explorer"
		kicker={t.explorer.kicker}
		title={t.explorer.title}
		points={t.explorer.points}
	>
		{#snippet text()}{t.explorer.text}{/snippet}
		{#snippet shot()}<Shot name="icicle" {lang} alt={t.shots.icicle} />{/snippet}
	</Showcase>

	<Showcase
		id="deletion"
		kicker={t.deletion.kicker}
		title={t.deletion.title}
		points={t.deletion.points}
		reverse
	>
		{#snippet text()}{t.deletion.text}{/snippet}
		{#snippet shot()}<Shot name="delete" {lang} alt={t.shots.delete} />{/snippet}
		{#snippet after()}
			<aside class="warning" aria-labelledby="warning-title">
				<TriangleAlert size={20} strokeWidth={2} aria-hidden="true" />
				<div>
					<h3 id="warning-title">{t.warning.title}</h3>
					<p>{t.warning.text}</p>
				</div>
			</aside>
		{/snippet}
	</Showcase>

	<Showcase
		id="suggestions"
		kicker={t.suggestions.kicker}
		title={t.suggestions.title}
		points={t.suggestions.points}
	>
		{#snippet text()}{t.suggestions.text}{/snippet}
		{#snippet shot()}<Shot name="suggestions" {lang} alt={t.shots.suggestions} />{/snippet}
	</Showcase>

	<Showcase id="ai" kicker={t.ai.kicker} title={t.ai.title} points={t.ai.points} reverse>
		{#snippet text()}{aiText[0]}<a href={CLAUDE_CODE}>{t.ai.claude}</a>{aiText[1]}{/snippet}
		{#snippet shot()}<Shot name="ai" {lang} alt={t.shots.ai} />{/snippet}
	</Showcase>

	<Showcase id="platforms" kicker={t.platforms.kicker} title={t.platforms.title} points={[]}>
		{#snippet text()}{t.platforms.text}{/snippet}
		{#snippet shot()}
			<Shot name="drives" {lang} alt={t.shots.drives} height={520} frame="windows" />
		{/snippet}
	</Showcase>

	<section id="install" class="site-container install" aria-labelledby="install-title">
		<div class="heading site-reveal">
			<p class="kicker">{t.install.kicker}</p>
			<h2 id="install-title">{t.install.title}</h2>
			<p class="intro">{t.install.intro}</p>
		</div>
		<div class="systems">
			{#each [{ os: t.install.macos, Icon: Apple }, { os: t.install.windows, Icon: Monitor }] as { os, Icon } (os.title)}
				<article class="card site-reveal">
					<header>
						<span class="icon" aria-hidden="true"><Icon size={20} strokeWidth={2} /></span>
						<div>
							<h3>{os.title}</h3>
							<p class="subtitle">{os.subtitle}</p>
						</div>
					</header>
					<ol>
						{#each os.steps as step (step)}
							<li>{step}</li>
						{/each}
					</ol>
					<p class="note">{os.note}</p>
				</article>
			{/each}
		</div>
		<div class="checksums card site-reveal">
			<h3>{t.install.checksums.title}</h3>
			<p>{t.install.checksums.text}</p>
			<pre><code>{t.install.checksums.macosCommand}</code></pre>
			<p>{t.install.checksums.windows}</p>
			<pre><code>{t.install.checksums.windowsCommand}</code></pre>
			<p class="note">{t.install.updates}</p>
		</div>
	</section>

	<section id="privacy" class="site-container privacy" aria-labelledby="privacy-title">
		<div class="heading site-reveal">
			<p class="kicker">{t.privacy.kicker}</p>
			<h2 id="privacy-title">{t.privacy.title}</h2>
		</div>
		<ul class="cards three">
			{#each t.privacy.items as item (item.title)}
				<li class="card site-reveal">
					<span class="icon" aria-hidden="true"><ShieldCheck size={20} strokeWidth={2} /></span>
					<h3>{item.title}</h3>
					<p>{item.text}</p>
				</li>
			{/each}
		</ul>
	</section>

	<section class="site-container closing site-reveal" aria-labelledby="closing-title">
		<img src={logo} alt="" width="72" height="72" />
		<h2 id="closing-title">{t.closing.title}</h2>
		<p>{t.closing.text}</p>
		<Downloads {t} {downloads} />
		<aside id="coffee" class="coffee" aria-labelledby="coffee-title">
			<span class="icon" aria-hidden="true"><Coffee size={22} strokeWidth={2} /></span>
			<div class="coffee-copy">
				<h3 id="coffee-title">{t.closing.coffeeTitle}</h3>
				<p>{t.closing.coffeeText}</p>
			</div>
			<a class="coffee-button" href={KOFI}>
				<Coffee size={18} strokeWidth={2} aria-hidden="true" />
				{t.closing.coffeeButton}
			</a>
		</aside>
	</section>
</main>

<Footer {t} />

<style>
	.hero {
		position: relative;
		overflow: hidden;
		padding-top: clamp(var(--bz-space-48), 8vw, calc(var(--bz-space-56) * 2));
	}

	/* Soft light from the colors of the legend, like a blurred treemap behind the headline. */
	.glow {
		position: absolute;
		inset: calc(-1 * var(--bz-space-56)) 0 auto;
		height: 70%;
		background:
			radial-gradient(40% 60% at 18% 30%, var(--site-glow-a), transparent 70%),
			radial-gradient(35% 55% at 82% 20%, var(--site-glow-b), transparent 70%),
			radial-gradient(30% 50% at 55% 75%, var(--site-glow-c), transparent 70%);
		filter: blur(var(--bz-space-40));
		pointer-events: none;
	}

	.hero-copy {
		position: relative;
		display: grid;
		justify-items: center;
		gap: var(--bz-space-20);
		text-align: center;
	}

	.hero-copy :global(.downloads) {
		justify-items: center;
	}

	.hero-copy :global(.buttons),
	.hero-copy :global(.meta) {
		justify-content: center;
	}

	.eyebrow {
		padding: var(--bz-space-4) var(--bz-space-14);
		border: var(--bz-stroke-1) solid var(--bz-accent-border);
		border-radius: var(--bz-radius-full);
		background: var(--bz-accent-surface);
		color: var(--bz-accent-text);
		font-size: var(--bz-type-size-13);
		font-weight: var(--bz-type-weight-medium);
	}

	h1 {
		max-width: 18ch;
		font-size: var(--site-type-hero);
		font-weight: var(--bz-type-weight-bold);
		letter-spacing: var(--bz-type-tracking-tighter);
	}

	.lead {
		max-width: var(--site-text-width);
		color: var(--bz-text-body);
		font-size: var(--site-type-lead);
	}

	.coffee-link {
		display: inline-flex;
		align-items: center;
		gap: var(--bz-space-8);
		padding: var(--bz-space-6) var(--bz-space-14);
		border: var(--bz-stroke-1) solid var(--bz-border);
		border-radius: var(--bz-radius-full);
		color: var(--bz-text-secondary);
		font-size: var(--bz-type-size-14);
		text-decoration: none;
		transition:
			color var(--bz-motion-fast-duration) ease,
			border-color var(--bz-motion-fast-duration) ease;
	}

	.coffee-link:hover {
		border-color: var(--bz-accent-border-strong);
		color: var(--bz-accent-text);
	}

	.coffee-link :global(svg) {
		color: var(--bz-accent);
	}

	.hero-shot {
		position: relative;
		margin-top: var(--bz-space-56);
	}

	.heading {
		display: grid;
		gap: var(--bz-space-12);
		justify-items: center;
		margin-bottom: var(--bz-space-40);
		text-align: center;
	}

	.kicker {
		color: var(--bz-accent);
		font-size: var(--bz-type-size-13);
		font-weight: var(--bz-type-weight-semibold);
		letter-spacing: var(--bz-type-tracking-wide);
		text-transform: uppercase;
	}

	h2 {
		font-size: var(--site-type-h2);
		letter-spacing: var(--bz-type-tracking-tight);
	}

	h3 {
		font-size: var(--site-type-h3);
		font-weight: var(--bz-type-weight-semibold);
	}

	.intro {
		max-width: var(--site-text-width);
		color: var(--bz-text-body);
		font-size: var(--site-type-lead);
	}

	.features,
	.install,
	.privacy {
		padding-top: var(--site-section-gap);
		padding-bottom: calc(var(--site-section-gap) / 2);
	}

	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr));
		gap: var(--bz-space-16);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.cards.three {
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
	}

	.card {
		display: grid;
		align-content: start;
		gap: var(--bz-space-10);
		padding: var(--bz-space-24);
		border: var(--bz-stroke-1) solid var(--bz-border);
		border-radius: var(--site-radius-card);
		background: var(--bz-bg-surface);
	}

	.card p {
		color: var(--bz-text-body);
	}

	.icon {
		display: inline-grid;
		place-items: center;
		width: var(--bz-space-40);
		height: var(--bz-space-40);
		border-radius: var(--bz-radius-10);
		background: var(--bz-accent-icon-surface);
		color: var(--bz-accent);
	}

	.warning {
		display: flex;
		gap: var(--bz-space-14);
		margin-top: var(--bz-space-8);
		padding: var(--bz-space-20);
		border: var(--bz-stroke-1) solid var(--bz-danger-border);
		border-radius: var(--site-radius-card);
		background: var(--bz-danger-surface);
		color: var(--bz-danger-text);
	}

	.warning :global(svg) {
		flex: none;
		color: var(--bz-danger);
	}

	.warning h3 {
		margin-bottom: var(--bz-space-6);
		font-size: var(--bz-type-size-16);
	}

	.warning p {
		color: var(--bz-danger-text-muted);
		font-size: var(--bz-type-size-15);
	}

	.systems {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr));
		gap: var(--bz-space-16);
	}

	.systems header {
		display: flex;
		align-items: center;
		gap: var(--bz-space-14);
	}

	.subtitle,
	.note {
		color: var(--bz-text-secondary);
		font-size: var(--bz-type-size-14);
	}

	ol {
		display: grid;
		gap: var(--bz-space-10);
		margin: var(--bz-space-8) 0;
		padding-inline-start: var(--bz-space-20);
		color: var(--bz-text-body);
	}

	ol li::marker {
		color: var(--bz-accent);
		font-family: var(--bz-type-family-mono);
	}

	.checksums {
		margin-top: var(--bz-space-16);
	}

	pre {
		margin: 0;
		padding: var(--bz-space-12) var(--bz-space-16);
		overflow-x: auto;
		border: var(--bz-stroke-1) solid var(--bz-border);
		border-radius: var(--bz-radius-8);
		background: var(--bz-bg-code);
	}

	pre code {
		padding: 0;
		border: 0;
		background: none;
	}

	.closing {
		display: grid;
		justify-items: center;
		gap: var(--bz-space-20);
		padding-top: var(--site-section-gap);
		text-align: center;
	}

	.closing img {
		width: calc(var(--bz-space-56) + var(--bz-space-16));
		height: calc(var(--bz-space-56) + var(--bz-space-16));
	}

	.closing > p {
		max-width: var(--site-text-width);
		color: var(--bz-text-body);
		font-size: var(--site-type-lead);
	}

	.coffee {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--bz-space-16) var(--bz-space-20);
		width: min(100%, 760px);
		margin-top: var(--bz-space-32);
		padding: var(--bz-space-24);
		border: var(--bz-stroke-1) solid var(--bz-accent-border);
		border-radius: var(--site-radius-card);
		background: var(--bz-accent-surface);
		text-align: start;
	}

	.coffee-copy {
		display: grid;
		flex: 1 1 320px;
		gap: var(--bz-space-6);
	}

	.coffee-copy h3 {
		color: var(--bz-accent-text);
	}

	.coffee-copy p {
		color: var(--bz-accent-text-muted);
		font-size: var(--bz-type-size-15);
	}

	.coffee-button {
		display: inline-flex;
		align-items: center;
		gap: var(--bz-space-8);
		padding: var(--bz-space-12) var(--bz-space-20);
		border-radius: var(--bz-radius-12);
		background: var(--bz-accent);
		color: var(--bz-text-inverse);
		font-weight: var(--bz-type-weight-semibold);
		text-decoration: none;
		transition:
			background var(--bz-motion-fast-duration) ease,
			translate var(--bz-motion-fast-duration) ease;
	}

	.coffee-button:hover {
		background: var(--bz-accent-hover);
		translate: 0 calc(-1 * var(--bz-stroke-1));
	}

	.closing :global(.downloads) {
		justify-items: center;
	}

	.closing :global(.buttons),
	.closing :global(.meta) {
		justify-content: center;
	}
</style>
