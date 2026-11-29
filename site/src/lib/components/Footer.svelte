<!-- The foot of a language page: what it is, the license, the project's links and the credits. -->
<script lang="ts">
	import logo from '../../../../src-tauri/icons/source.svg';
	import type { Messages } from '../i18n/index.ts';
	import { FILE, ISSUES, KOFI, REPO } from '../project.ts';

	let { t }: { t: Messages } = $props();

	const links = $derived([
		{ href: REPO, label: t.footer.code },
		{ href: ISSUES, label: t.footer.issues },
		{ href: FILE('LICENSE'), label: t.footer.licenseLink },
		{ href: FILE('SECURITY.md'), label: t.footer.security },
		{ href: FILE('THIRD-PARTY-NOTICES.md'), label: t.footer.notices },
		{ href: KOFI, label: t.footer.coffee }
	]);
</script>

<footer class="footer">
	<div class="site-container grid">
		<div class="about">
			<p class="brand"><img src={logo} alt="" width="24" height="24" /> Barrendero</p>
			<p>{t.footer.tagline}</p>
			<p class="muted">{t.footer.license}</p>
		</div>
		<nav aria-label={t.footer.linksLabel}>
			<ul>
				{#each links as link (link.href)}
					<li><a href={link.href}>{link.label}</a></li>
				{/each}
			</ul>
		</nav>
	</div>
	<div class="site-container legal">
		<p>{t.footer.copyright}</p>
		<p>{t.footer.credits}</p>
	</div>
</footer>

<style>
	.footer {
		margin-top: var(--site-section-gap);
		padding-block: var(--bz-space-48) var(--bz-space-32);
		border-top: var(--bz-stroke-1) solid var(--bz-border);
		background: var(--bz-bg-sunken);
		color: var(--bz-text-secondary);
		font-size: var(--bz-type-size-14);
	}

	.grid {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--bz-space-32);
	}

	.about {
		display: grid;
		gap: var(--bz-space-8);
		max-width: 44ch;
	}

	.brand {
		display: flex;
		align-items: center;
		gap: var(--bz-space-8);
		color: var(--bz-text-primary);
		font-weight: var(--bz-type-weight-bold);
		font-size: var(--bz-type-size-16);
	}

	.brand img {
		width: var(--bz-space-24);
		height: var(--bz-space-24);
	}

	.muted {
		color: var(--bz-text-secondary);
	}

	ul {
		display: grid;
		grid-template-columns: repeat(2, auto);
		gap: var(--bz-space-10) var(--bz-space-32);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	a {
		color: var(--bz-text-primary);
		text-decoration: none;
	}

	a:hover {
		text-decoration: underline;
		text-underline-offset: var(--bz-space-3);
	}

	.legal {
		display: grid;
		gap: var(--bz-space-6);
		margin-top: var(--bz-space-32);
		padding-top: var(--bz-space-20);
		border-top: var(--bz-stroke-1) solid var(--bz-border);
		font-size: var(--bz-type-size-12);
	}
</style>
