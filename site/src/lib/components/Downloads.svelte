<!--
  Download buttons (RF-WEB-4, D5, D6): one per OS, to the installer of the latest published release
  (pre-releases included), or disabled with «Próximamente» when that release does not have it.
  The visitor's OS (data-os on <html>, set by the inline script) goes first and stands out.
-->
<script lang="ts">
	import Clock from '@lucide/svelte/icons/clock';
	import Download from '@lucide/svelte/icons/download';

	import type { Downloads } from '../downloads.ts';
	import { format, type Messages } from '../i18n/index.ts';
	import { RELEASES } from '../project.ts';

	let { t, downloads }: { t: Messages; downloads: Downloads } = $props();

	const items = $derived([
		{
			os: 'mac',
			url: downloads.macos,
			label: t.downloads.macos,
			soon: t.downloads.soonMacos,
			note: t.downloads.macosNote
		},
		{
			os: 'windows',
			url: downloads.windows,
			label: t.downloads.windows,
			soon: t.downloads.soonWindows,
			note: t.downloads.windowsNote
		}
	]);
</script>

<div class="downloads">
	<ul class="buttons" aria-label={t.downloads.label}>
		{#each items as item (item.os)}
			<li class="item os-{item.os}">
				{#if item.url}
					<a class="button" href={item.url}>
						<Download size={18} strokeWidth={2} aria-hidden="true" />
						<span class="text">
							<span class="label">{item.label}</span>
							<span class="note">{item.note}</span>
						</span>
					</a>
				{:else}
					<span class="button disabled" role="link" aria-disabled="true">
						<Clock size={18} strokeWidth={2} aria-hidden="true" />
						<span class="text">
							<span class="label">{item.soon}</span>
							<span class="note">{t.downloads.unavailable} · {item.note}</span>
						</span>
					</span>
				{/if}
			</li>
		{/each}
	</ul>
	<p class="meta">
		{#if downloads.version}
			<span class="version">{format(t.downloads.version, { version: downloads.version })}</span>
			{#if downloads.prerelease}
				<span class="badge">{t.downloads.beta}</span>
			{/if}
			<span aria-hidden="true">·</span>
		{/if}
		<a href={RELEASES}>{t.downloads.allReleases}</a>
	</p>
	{#if downloads.version && downloads.prerelease}
		<p class="beta-note">{t.downloads.betaNote}</p>
	{/if}
</div>

<style>
	.downloads {
		display: grid;
		gap: var(--bz-space-14);
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: var(--bz-space-12);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.button {
		display: inline-flex;
		align-items: center;
		gap: var(--bz-space-12);
		min-height: var(--bz-space-56);
		padding: var(--bz-space-10) var(--bz-space-20);
		border-radius: var(--bz-radius-12);
		border: var(--bz-stroke-1) solid transparent;
		background: var(--bz-accent);
		color: var(--bz-text-inverse);
		text-decoration: none;
		transition:
			background var(--bz-motion-fast-duration) ease,
			translate var(--bz-motion-fast-duration) ease;
	}

	a.button:hover {
		background: var(--bz-accent-hover);
		translate: 0 calc(-1 * var(--bz-stroke-1));
	}

	.text {
		display: grid;
		text-align: start;
	}

	.label {
		font-weight: var(--bz-type-weight-semibold);
		font-size: var(--bz-type-size-15);
	}

	.note {
		font-size: var(--bz-type-size-12);
		opacity: 0.8;
	}

	/* The visitor's OS stands out; the other one stays visible as a secondary button (D6). */
	:global(html[data-os='windows']) .os-windows,
	:global(html[data-os='mac']) .os-mac {
		order: -1;
	}

	:global(html[data-os='windows']) .os-mac a.button,
	:global(html[data-os='mac']) .os-windows a.button {
		background: var(--bz-bg-raised);
		border-color: var(--bz-border-strong);
		color: var(--bz-text-primary);
	}

	:global(html[data-os='windows']) .os-mac a.button:hover,
	:global(html[data-os='mac']) .os-windows a.button:hover {
		background: var(--bz-bg-menu-hover);
		border-color: var(--bz-border-hover);
	}

	.button.disabled {
		background: var(--bz-bg-surface);
		border-color: var(--bz-border);
		border-style: dashed;
		color: var(--bz-text-secondary);
		cursor: not-allowed;
	}

	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--bz-space-8);
		color: var(--bz-text-secondary);
		font-size: var(--bz-type-size-14);
	}

	.meta a {
		color: var(--bz-text-primary);
		text-underline-offset: var(--bz-space-3);
	}

	.version {
		font-family: var(--bz-type-family-mono);
		font-size: var(--bz-type-size-13);
	}

	.badge {
		padding: 0 var(--bz-space-8);
		border-radius: var(--bz-radius-full);
		background: var(--bz-accent-chip);
		border: var(--bz-stroke-1) solid var(--bz-accent-border);
		color: var(--bz-accent-text);
		font-size: var(--bz-type-size-12);
		font-weight: var(--bz-type-weight-semibold);
		text-transform: uppercase;
		letter-spacing: var(--bz-type-tracking-wide);
	}

	.beta-note {
		color: var(--bz-text-secondary);
		font-size: var(--bz-type-size-13);
	}
</style>
