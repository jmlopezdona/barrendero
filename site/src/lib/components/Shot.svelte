<!--
  A screenshot of the app in a window frame drawn in CSS (D8): in the theme on screen and in the
  page's language. Two images, one per theme, and CSS shows the one of the theme on screen: the
  system's, or the one chosen with the switch (data-theme, D11), which a <picture> could not follow.
  Both are lazy, so the hidden one is not downloaded. The images are 2× of a 1440 px wide window.
-->
<script lang="ts">
	import { asset } from '$app/paths';

	import type { Lang } from '../i18n/index.ts';

	/** The screenshots `pnpm site:shots` takes (scripts/shots.mjs). */
	type ShotName = 'explorer' | 'icicle' | 'delete' | 'suggestions' | 'ai' | 'drives';

	type Props = {
		name: ShotName;
		lang: Lang;
		alt: string;
		/** Height of the window in CSS pixels (the screenshots are 1440 wide). */
		height?: number;
		frame?: 'mac' | 'windows';
		/** The first screenshot of the page: loaded at once, and tilted until it scrolls in. */
		hero?: boolean;
	};

	let { name, lang, alt, height = 900, frame = 'mac', hero = false }: Props = $props();

	const dark = $derived(asset(`shots/${name}-dark-${lang}.png`));
	const light = $derived(asset(`shots/${name}-light-${lang}.png`));
</script>

<figure class="window frame-{frame}" class:hero>
	<div class="titlebar" aria-hidden="true">
		{#if frame === 'mac'}
			<span class="dots"><i></i><i></i><i></i></span>
		{:else}
			<span class="controls"><i class="min"></i><i class="max"></i><i class="close"></i></span>
		{/if}
	</div>
	{#each [{ src: dark, theme: 'dark' }, { src: light, theme: 'light' }] as image (image.theme)}
		<img
			class="shot-{image.theme}"
			src={image.src}
			{alt}
			width="1440"
			{height}
			loading="lazy"
			fetchpriority={hero ? 'high' : 'auto'}
			decoding="async"
		/>
	{/each}
</figure>

<style>
	.window {
		margin: 0;
		overflow: hidden;
		border-radius: var(--site-radius-window);
		border: var(--bz-stroke-1) solid var(--bz-border-strong);
		background: var(--bz-bg-canvas);
		box-shadow: var(--site-shot-shadow);
	}

	.titlebar {
		display: flex;
		align-items: center;
		height: var(--bz-space-28);
		padding-inline: var(--bz-space-12);
		background: var(--bz-bg-surface);
		border-bottom: var(--bz-stroke-1) solid var(--bz-border);
	}

	.frame-windows .titlebar {
		justify-content: flex-end;
	}

	.dots,
	.controls {
		display: flex;
		gap: var(--bz-space-8);
	}

	.dots i {
		width: var(--bz-space-10);
		height: var(--bz-space-10);
		border-radius: var(--bz-radius-full);
		background: var(--bz-border-strong);
	}

	/* The traffic lights of macOS, in the app's own colors. */
	.dots i:nth-child(1) {
		background: var(--bz-danger);
	}

	.dots i:nth-child(2) {
		background: var(--bz-accent);
	}

	.dots i:nth-child(3) {
		background: var(--bz-success);
	}

	/* The minimize, maximize and close glyphs of Windows 11, drawn with borders. */
	.controls {
		gap: var(--bz-space-20);
		padding-inline-end: var(--bz-space-4);
	}

	.controls i {
		position: relative;
		width: var(--bz-space-10);
		height: var(--bz-space-10);
		color: var(--bz-text-secondary);
	}

	.controls .min::after {
		content: '';
		position: absolute;
		inset: 50% 0 auto;
		border-top: var(--bz-stroke-1) solid currentColor;
	}

	.controls .max {
		border: var(--bz-stroke-1) solid currentColor;
		border-radius: var(--bz-radius-2);
	}

	.controls .close::before,
	.controls .close::after {
		content: '';
		position: absolute;
		inset: 50% -15% auto;
		border-top: var(--bz-stroke-1) solid currentColor;
		rotate: 45deg;
	}

	.controls .close::after {
		rotate: -45deg;
	}

	img {
		width: 100%;
		height: auto;
	}

	.shot-light {
		display: none;
	}

	@media (prefers-color-scheme: light) {
		:global(:root:not([data-theme='dark'])) .shot-light {
			display: block;
		}

		:global(:root:not([data-theme='dark'])) .shot-dark {
			display: none;
		}
	}

	:global(:root[data-theme='light']) .shot-light {
		display: block;
	}

	:global(:root[data-theme='light']) .shot-dark {
		display: none;
	}

	/* The first screenshot leans back and straightens up as the page scrolls (D10). */
	@supports (animation-timeline: view()) {
		@media (prefers-reduced-motion: no-preference) {
			.hero {
				transform-origin: 50% 0;
				animation: straighten linear both;
				animation-timeline: view();
				animation-range: entry 10% cover 45%;
			}
		}
	}

	@keyframes straighten {
		from {
			transform: perspective(var(--site-perspective)) rotateX(var(--site-tilt)) scale(0.96);
		}
		to {
			transform: none;
		}
	}
</style>
