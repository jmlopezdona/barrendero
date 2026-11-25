<!--
  «Para borrar» bar (add-deletion-cart, D10): at the foot of the Explorer, the title, the total,
  one removable chip per marked item and the main button, in one row on `accent.surface`.

  The chips take one line. The bar measures them (a hidden copy, so the visible ones never jump)
  and shows those that fit, then «+N»; «+N» unfolds the bar into several lines, up to
  `cart.open-max` high with its own scroll, and «Ver menos» folds it again. Removing a chip moves
  the focus to the next one (or the previous one); when the last one goes, the screen decides.
  Without items it shows `empty` (how to mark) in the place of the chips, at the same height, so
  that the screen does not change size when the first item is marked.

  Presentational: texts already formatted, actions through callbacks.
-->
<script lang="ts">
	import { tick } from 'svelte';
	import Button from './Button.svelte';
	import Chip from './Chip.svelte';
	import { fitCount } from './cart-bar.ts';

	type Item = {
		/** Stable key, e.g. the node id. */
		id: string | number;
		label: string;
		/** Already formatted size («29,4 GB»). */
		detail: string;
		/** Accessible name of the remove button («Quitar Caches»). */
		removeLabel: string;
	};

	type Props = {
		title: string;
		/** Already formatted total («108 GB»). */
		total: string;
		items: Item[];
		/** Accessible name of the list of chips. */
		listLabel: string;
		/** The chip that unfolds the bar: its text («+12») and accessible name («Ver las 12 restantes»). */
		more: (hidden: number) => { label: string; ariaLabel: string };
		/** The button that folds it again («Ver menos»). */
		lessLabel: string;
		/** Shown instead of the chips when there are no items: how to mark. */
		empty: string;
		actionLabel: string;
		actionDisabled?: boolean;
		onremove: (id: Item['id']) => void;
		onaction?: () => void;
		[key: `data-${string}`]: unknown;
	};

	let {
		title,
		total,
		items,
		listLabel,
		more,
		lessLabel,
		empty,
		actionLabel,
		actionDisabled = false,
		onremove,
		onaction,
		...rest
	}: Props = $props();

	let open = $state(false);
	let list: HTMLElement | undefined = $state();
	let measure: HTMLElement | undefined = $state();
	let available = $state(0);
	let widths = $state<number[]>([]);
	let gap = $state(0);
	let moreWidth = $state(0);

	const fit = $derived(fitCount(widths, gap, available, moreWidth));
	const hidden = $derived(Math.max(0, items.length - fit));
	const shown = $derived(open ? items : items.slice(0, fit));
	const moreText = $derived(more(hidden));
	// Folded again when everything fits.
	$effect(() => {
		if (hidden === 0) open = false;
	});

	/** Widths of the chips (and of the widest «+N») from the hidden copy. */
	function remeasure() {
		if (!measure) return;
		const chips = [...measure.querySelectorAll<HTMLElement>('[data-chip]')];
		widths = chips.map((chip) => chip.getBoundingClientRect().width);
		moreWidth =
			measure.querySelector<HTMLElement>('[data-more]')?.getBoundingClientRect().width ?? 0;
		gap = parseFloat(getComputedStyle(measure).columnGap) || 0;
	}

	$effect(() => {
		if (!list) return;
		const observer = new ResizeObserver(() => {
			available = list?.clientWidth ?? 0;
		});
		observer.observe(list);
		return () => observer.disconnect();
	});

	$effect(() => {
		void items.length;
		void items.map((i) => i.label + i.detail).join();
		void tick().then(remeasure);
	});

	/** Where the focus goes after a chip is removed. */
	let refocus: number | undefined;

	function remove(index: number, id: Item['id']) {
		refocus = index;
		onremove(id);
		void tick().then(() => {
			if (refocus === undefined || !list) return;
			const buttons = [...list.querySelectorAll<HTMLButtonElement>('[data-chip] button')];
			buttons[Math.min(refocus, buttons.length - 1)]?.focus();
			refocus = undefined;
		});
	}
</script>

<section class="bar" class:open aria-label={title} {...rest}>
	<div class="head">
		<h2 class="title">{title}</h2>
		<span class="total bz-mono" data-testid="cart-total">{total}</span>
	</div>
	{#if items.length === 0}
		<p class="empty" data-testid="cart-empty">{empty}</p>
	{/if}
	<ul class="chips" class:none={items.length === 0} aria-label={listLabel} bind:this={list}>
		{#each shown as item, index (item.id)}
			<li data-chip>
				<Chip
					label={item.label}
					detail={item.detail}
					removeLabel={item.removeLabel}
					onremove={() => remove(index, item.id)}
				/>
			</li>
		{/each}
		{#if hidden > 0}
			<li>
				<button
					type="button"
					class="more"
					aria-expanded={open}
					aria-label={open ? undefined : moreText.ariaLabel}
					onclick={() => (open = !open)}
				>
					{open ? lessLabel : moreText.label}
				</button>
			</li>
		{/if}
	</ul>
	<!-- Hidden copy that measures every chip; invisible to the screen reader and to Tab. -->
	<ul class="chips measure" aria-hidden="true" bind:this={measure}>
		{#each items as item (item.id)}
			<li data-chip>
				<Chip label={item.label} detail={item.detail} removeLabel={item.removeLabel} />
			</li>
		{/each}
		<li data-more><span class="more">{more(items.length).label}</span></li>
	</ul>
	<div class="action">
		<Button variant="primary" disabled={actionDisabled} onclick={() => onaction?.()}>
			{actionLabel}
		</Button>
	</div>
</section>

<style>
	.bar {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--bz-space-16);
		padding: var(--bz-space-12) var(--bz-space-12) var(--bz-space-12) var(--bz-space-20);
		border: var(--bz-stroke-1) solid var(--bz-accent-border);
		border-radius: var(--bz-radius-14);
		background: var(--bz-accent-surface);
	}

	.bar.open {
		align-items: flex-start;
	}

	.head {
		display: flex;
		flex: none;
		align-items: center;
		gap: var(--bz-space-10);
		min-height: var(--bz-target-min);
	}

	.title {
		margin: 0;
		font-size: var(--bz-type-size-15);
		font-weight: var(--bz-type-weight-semibold);
		color: var(--bz-accent-text);
	}

	.total {
		font-size: var(--bz-type-size-20);
		font-weight: var(--bz-type-weight-bold);
		color: var(--bz-accent);
	}

	.chips {
		display: flex;
		flex: 1 1 auto;
		flex-wrap: nowrap;
		align-items: center;
		align-content: flex-start;
		gap: var(--bz-space-6);
		min-width: 0;
		min-height: var(--bz-target-min);
		margin: 0;
		padding: 0;
		overflow: hidden;
		list-style: none;
	}

	.chips.none {
		display: none;
	}

	.empty {
		flex: 1 1 auto;
		min-width: 0;
		margin: 0;
		font-size: var(--bz-type-size-13);
		line-height: var(--bz-type-line-height-normal);
		color: var(--bz-accent-text-muted);
	}

	.open .chips {
		flex-wrap: wrap;
		max-height: var(--bz-cart-open-max);
		overflow-y: auto;
	}

	.chips > li {
		display: flex;
		flex: none;
		max-width: 100%;
	}

	.measure {
		position: absolute;
		top: 0;
		left: 0;
		visibility: hidden;
		pointer-events: none;
	}

	.more {
		min-height: var(--bz-space-32);
		padding: 0 var(--bz-space-12);
		border: var(--bz-stroke-1) solid var(--bz-accent-border);
		border-radius: var(--bz-radius-full);
		background: transparent;
		color: var(--bz-accent-text);
		font: inherit;
		font-size: var(--bz-type-size-13);
		font-weight: var(--bz-type-weight-semibold);
		white-space: nowrap;
		cursor: pointer;
	}

	.more:focus-visible {
		outline: var(--bz-stroke-2) solid var(--bz-focus-ring);
		outline-offset: var(--bz-stroke-2);
	}

	span.more {
		display: inline-flex;
		align-items: center;
		box-sizing: border-box;
	}

	.action {
		flex: none;
	}

	.open .action,
	.open .head {
		align-self: flex-start;
	}
</style>
