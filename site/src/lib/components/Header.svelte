<!--
  Top bar of a language page: logo, sections, GitHub, the ES | EN selector (D4) and the theme switch
  (D11). The selector is a plain link to the other language; the inline script remembers the
  choice and keeps the section. The switch only works with that script, so it is hidden without it;
  its accessible name is set by the script to what it will do, and its icon to the theme on screen.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import Code from '@lucide/svelte/icons/code';
	import Moon from '@lucide/svelte/icons/moon';
	import Sun from '@lucide/svelte/icons/sun';

	import logo from '../../../../src-tauri/icons/source.svg';
	import { type Lang, type Messages } from '../i18n/index.ts';
	import { REPO } from '../project.ts';

	let { t }: { t: Messages } = $props();

	const root = resolve('/');
	const other: Lang = $derived(t.lang === 'es' ? 'en' : 'es');
</script>

<a class="skip" href="#main">{t.nav.skip}</a>
<header class="header">
	<div class="site-container bar">
		<a class="brand" href="{root}{t.lang}/" aria-label={t.nav.home}>
			<img src={logo} alt="" width="28" height="28" />
			<span>Barrendero</span>
		</a>
		<nav aria-label={t.nav.label}>
			<ul class="sections">
				<li><a href="#features">{t.nav.features}</a></li>
				<li><a href="#install">{t.nav.install}</a></li>
				<li><a href="#privacy">{t.nav.privacy}</a></li>
			</ul>
		</nav>
		<div class="actions">
			<a class="github" href={REPO} aria-label={t.nav.githubLabel}>
				<Code size={16} strokeWidth={2} aria-hidden="true" />
				<span>{t.nav.github}</span>
			</a>
			<button
				type="button"
				class="theme"
				data-theme-toggle
				data-to-light={t.nav.themeToLight}
				data-to-dark={t.nav.themeToDark}
				aria-label={t.nav.themeToLight}
			>
				<span class="sun"><Sun size={16} strokeWidth={2} aria-hidden="true" /></span>
				<span class="moon"><Moon size={16} strokeWidth={2} aria-hidden="true" /></span>
			</button>
			<a
				class="language"
				href="{root}{other}/"
				hreflang={other}
				lang={other}
				data-lang={other}
				aria-label={t.nav.otherLanguage}
			>
				<span class:current={t.lang === 'es'}>ES</span>
				<span aria-hidden="true" class="divider">|</span>
				<span class:current={t.lang === 'en'}>EN</span>
			</a>
		</div>
	</div>
</header>

<style>
	.skip {
		position: absolute;
		left: var(--bz-space-16);
		top: calc(-1 * var(--bz-space-56));
		z-index: 2;
		padding: var(--bz-space-8) var(--bz-space-16);
		border-radius: var(--bz-radius-8);
		background: var(--bz-accent);
		color: var(--bz-text-inverse);
		font-weight: var(--bz-type-weight-semibold);
	}

	.skip:focus {
		top: var(--bz-space-8);
	}

	.header {
		position: sticky;
		top: 0;
		z-index: 1;
		background: color-mix(in oklab, var(--bz-bg-canvas) 82%, transparent);
		backdrop-filter: blur(var(--bz-space-14)) saturate(1.4);
		border-bottom: var(--bz-stroke-1) solid color-mix(in oklab, var(--bz-border) 70%, transparent);
	}

	.bar {
		display: flex;
		align-items: center;
		gap: var(--bz-space-24);
		height: var(--site-header-height);
	}

	.brand {
		display: inline-flex;
		align-items: center;
		gap: var(--bz-space-10);
		font-weight: var(--bz-type-weight-bold);
		font-size: var(--bz-type-size-17);
		text-decoration: none;
		letter-spacing: var(--bz-type-tracking-tight);
	}

	.brand img {
		width: var(--bz-space-28);
		height: var(--bz-space-28);
	}

	nav {
		margin-inline-start: auto;
	}

	.sections {
		display: flex;
		gap: var(--bz-space-24);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.sections a,
	.github,
	.language {
		color: var(--bz-text-secondary);
		font-size: var(--bz-type-size-14);
		font-weight: var(--bz-type-weight-medium);
		text-decoration: none;
		transition: color var(--bz-motion-fast-duration) ease;
	}

	.sections a:hover,
	.github:hover,
	.language:hover {
		color: var(--bz-text-primary);
	}

	.actions {
		display: flex;
		align-items: center;
		gap: var(--bz-space-16);
	}

	.github {
		display: inline-flex;
		align-items: center;
		gap: var(--bz-space-6);
	}

	.language {
		display: inline-flex;
		gap: var(--bz-space-6);
		padding: var(--bz-space-4) var(--bz-space-10);
		border: var(--bz-stroke-1) solid var(--bz-border);
		border-radius: var(--bz-radius-full);
		font-family: var(--bz-type-family-mono);
		font-size: var(--bz-type-size-12);
	}

	.theme {
		display: inline-grid;
		place-items: center;
		width: var(--bz-space-32);
		height: var(--bz-space-28);
		padding: 0;
		border: var(--bz-stroke-1) solid var(--bz-border);
		border-radius: var(--bz-radius-full);
		background: none;
		color: var(--bz-text-secondary);
		cursor: pointer;
		transition: color var(--bz-motion-fast-duration) ease;
	}

	.theme:hover {
		color: var(--bz-text-primary);
	}

	.theme span {
		display: inline-flex;
	}

	/* The icon is the theme the switch goes to: the sun on dark, the moon on light. */
	.moon {
		display: none !important;
	}

	@media (prefers-color-scheme: light) {
		:global(:root:not([data-theme='dark'])) .sun {
			display: none !important;
		}

		:global(:root:not([data-theme='dark'])) .moon {
			display: inline-flex !important;
		}
	}

	:global(:root[data-theme='light']) .sun {
		display: none !important;
	}

	:global(:root[data-theme='light']) .moon {
		display: inline-flex !important;
	}

	/* Without the inline script the switch could not work (RF-WEB-6). */
	:global(:root:not([data-js])) .theme {
		display: none;
	}

	.language .current {
		color: var(--bz-accent);
	}

	.divider {
		color: var(--bz-text-disabled);
	}

	@media (max-width: 760px) {
		nav,
		.github span {
			display: none;
		}

		.actions {
			margin-inline-start: auto;
		}
	}
</style>
