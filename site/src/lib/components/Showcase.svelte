<!--
  A feature of the app told next to its screenshot: kicker, title, text, a few points and the
  screenshot, which alternates sides on wide screens.
-->
<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import type { Snippet } from 'svelte';

	type Props = {
		id: string;
		kicker: string;
		title: string;
		points: readonly string[];
		/** The text, which may hold links. */
		text: Snippet;
		shot: Snippet;
		reverse?: boolean;
		after?: Snippet;
	};

	let { id, kicker, title, points, text, shot, reverse = false, after }: Props = $props();
</script>

<section {id} class="showcase site-container" class:reverse aria-labelledby="{id}-title">
	<div class="copy site-reveal">
		<p class="kicker">{kicker}</p>
		<h2 id="{id}-title">{title}</h2>
		<p class="text">{@render text()}</p>
		<ul class="points">
			{#each points as point (point)}
				<li><Check size={16} strokeWidth={2.5} aria-hidden="true" /><span>{point}</span></li>
			{/each}
		</ul>
		{@render after?.()}
	</div>
	<div class="media site-reveal">{@render shot()}</div>
</section>

<style>
	.showcase {
		display: grid;
		gap: var(--bz-space-40);
		align-items: center;
		padding-block: calc(var(--site-section-gap) / 2);
	}

	@media (min-width: 960px) {
		.showcase {
			grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
			gap: var(--bz-space-56);
		}

		.reverse .copy {
			order: 2;
		}
	}

	.copy {
		display: grid;
		gap: var(--bz-space-16);
		max-width: var(--site-text-width);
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

	.text {
		color: var(--bz-text-body);
		font-size: var(--site-type-lead);
	}

	.text :global(a) {
		color: var(--bz-accent);
		text-underline-offset: var(--bz-space-3);
	}

	.points {
		display: grid;
		gap: var(--bz-space-10);
		margin: 0;
		padding: 0;
		list-style: none;
		color: var(--bz-text-primary);
	}

	.points li {
		display: flex;
		gap: var(--bz-space-10);
		align-items: baseline;
	}

	.points :global(svg) {
		flex: none;
		color: var(--bz-success-text);
		translate: 0 var(--bz-space-3);
	}
</style>
