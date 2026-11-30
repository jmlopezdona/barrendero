<!--
  Context menu (add-folder-panel, D6): an optional header (name, size and path of the element)
  and a list of entries with an icon, a label, an optional shortcut and an optional small badge,
  separators and disabled entries. Positioned at `x`, `y` in the coordinates of its closest
  positioned ancestor, which gives `bounds`, and mirrored when it does not fit (`placeMenu`).

  Keyboard: the first enabled entry takes the focus when it opens; ↑/↓ (skipping separators and
  disabled entries), Inicio and Fin move; Intro or Espacio choose; Esc, Tab or a click outside
  close it. Giving the focus back to whatever opened it is the screen's job (`onclose`).
-->
<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { truncateMiddle } from '#lib/format/path.ts';
	import Badge from './Badge.svelte';
	import Icon from './Icon.svelte';
	import { nextEnabled, placeMenu, type MenuItem } from './menu.ts';
	import type { Size } from './tooltip.ts';

	type Props = {
		x: number;
		y: number;
		bounds: Size;
		/** The element the menu acts on; `path` is the full one, cut in the middle to `maxPathChars`. */
		header?: { name: string; size: string; path: string };
		items: MenuItem[];
		/** Accessible name of the menu («Acciones de DerivedData»). */
		label: string;
		onselect: (id: string) => void;
		onclose: () => void;
		maxPathChars?: number;
		/** Focus the first entry when it opens (only `/catalog` turns it off, for its static menus). */
		autofocus?: boolean;
		[key: `data-${string}`]: unknown;
	};

	let {
		x,
		y,
		bounds,
		header,
		items,
		label,
		onselect,
		onclose,
		maxPathChars = 38,
		autofocus = true,
		...rest
	}: Props = $props();

	let menu: HTMLDivElement | undefined = $state();
	let width = $state(0);
	let height = $state(0);
	const place = $derived(placeMenu({ x, y }, { width, height }, bounds));
	function entry(index: number): HTMLButtonElement | null | undefined {
		return menu?.querySelector<HTMLButtonElement>(`[data-index="${index}"]`);
	}

	function focusEntry(index: number | undefined) {
		if (index !== undefined) entry(index)?.focus();
	}

	/** Index of the focused entry, or -1. */
	function current(): number {
		const focused = document.activeElement;
		return focused instanceof HTMLElement && menu?.contains(focused)
			? Number(focused.dataset.index ?? -1)
			: -1;
	}

	function choose(index: number) {
		const item = items[index];
		if (item === 'separator' || item.disabled) return;
		onselect(item.id);
	}

	function onkeydown(event: KeyboardEvent) {
		const at = current();
		switch (event.key) {
			case 'ArrowDown':
				focusEntry(nextEnabled(items, at, 1));
				break;
			case 'ArrowUp':
				focusEntry(nextEnabled(items, at === -1 ? 0 : at, -1));
				break;
			case 'Home':
				focusEntry(nextEnabled(items, -1, 1));
				break;
			case 'End':
				focusEntry(nextEnabled(items, 0, -1));
				break;
			case 'Enter':
			case ' ':
				if (at !== -1) choose(at);
				break;
			case 'Escape':
			case 'Tab':
				onclose();
				break;
			default:
				return;
		}
		event.preventDefault();
		event.stopPropagation();
	}

	onMount(() => {
		if (autofocus) void tick().then(() => focusEntry(nextEnabled(items, -1, 1)));
		// Any press outside closes it: left or right button, before the click lands.
		const outside = (event: PointerEvent) => {
			if (menu && !menu.contains(event.target as Node)) onclose();
		};
		window.addEventListener('pointerdown', outside, true);
		return () => window.removeEventListener('pointerdown', outside, true);
	});
</script>

<div
	bind:this={menu}
	class="menu"
	role="menu"
	aria-label={label}
	tabindex="-1"
	bind:clientWidth={width}
	bind:clientHeight={height}
	style:left={`${place.x}px`}
	style:top={`${place.y}px`}
	data-side-x={place.side.x}
	data-side-y={place.side.y}
	{onkeydown}
	oncontextmenu={(event) => event.preventDefault()}
	{...rest}
>
	{#if header}
		<div class="header">
			<span class="line">
				<span class="name">{header.name}</span>
				<span class="size bz-mono">{header.size}</span>
			</span>
			<span class="path bz-mono" title={header.path}>
				{truncateMiddle(header.path, maxPathChars)}
			</span>
		</div>
		<div class="separator" role="separator"></div>
	{/if}
	{#each items as item, index (item === 'separator' ? `separator-${index}` : item.id)}
		{#if item === 'separator'}
			<div class="separator" role="separator"></div>
		{:else}
			<button
				data-index={index}
				type="button"
				role="menuitem"
				class="item"
				tabindex="-1"
				disabled={item.disabled}
				aria-label={item.detail ? `${item.label}. ${item.detail}` : undefined}
				onclick={() => choose(index)}
			>
				<Icon icon={item.icon} size="14" />
				<span class="label">{item.label}</span>
				{#if item.badge}<Badge size="small">{item.badge}</Badge>{/if}
				{#if item.shortcut}<kbd class="bz-mono">{item.shortcut}</kbd>{/if}
			</button>
			{#if item.detail}
				<!-- Already part of the entry's accessible name. -->
				<span class="detail" aria-hidden="true">{item.detail}</span>
			{/if}
		{/if}
	{/each}
</div>

<style>
	.menu {
		position: absolute;
		z-index: 20;
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-2);
		box-sizing: border-box;
		width: var(--bz-menu-width);
		max-width: 100%;
		padding: var(--bz-space-6);
		border: var(--bz-stroke-1) solid var(--bz-border-strong);
		border-radius: var(--bz-radius-12);
		background: var(--bz-bg-raised);
		box-shadow: var(--bz-shadow-menu);
		outline: none;
	}

	.header {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-2);
		padding: var(--bz-space-8) var(--bz-space-10) var(--bz-space-10);
	}

	.line {
		display: flex;
		justify-content: space-between;
		gap: var(--bz-space-8);
		font-size: var(--bz-type-size-14);
		font-weight: var(--bz-type-weight-semibold);
		color: var(--bz-text-primary);
	}

	.name {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.size {
		flex: none;
		font-weight: var(--bz-type-weight-medium);
	}

	.path {
		overflow: hidden;
		font-size: var(--bz-type-size-12);
		color: var(--bz-text-secondary);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.separator {
		height: var(--bz-stroke-1);
		margin: 0 var(--bz-space-4) var(--bz-space-4);
		background: var(--bz-border-strong);
	}

	.item {
		display: flex;
		align-items: center;
		gap: var(--bz-space-10);
		min-height: var(--bz-space-40);
		padding: 0 var(--bz-space-10);
		border: none;
		border-radius: var(--bz-radius-8);
		background: transparent;
		color: var(--bz-text-primary);
		font: inherit;
		font-size: var(--bz-type-size-14);
		font-weight: var(--bz-type-weight-medium);
		text-align: left;
		cursor: pointer;
		transition: background-color var(--bz-motion-fast-duration);
	}

	/* Opened with a right click, the first item is focused but not highlighted until the keyboard
	   moves (lib/focus/modality.ts, improve-dialog-close-and-focus, D7). */
	.item:hover:not(:disabled),
	:global(html:not([data-input='pointer'])) .item:focus-visible {
		background: var(--bz-bg-menu-hover);
	}

	.item:focus-visible {
		outline: var(--bz-stroke-2) solid var(--bz-accent);
		outline-offset: calc(-1 * var(--bz-stroke-2));
	}

	.item:disabled {
		color: var(--bz-text-disabled);
		cursor: default;
	}

	.label {
		flex: 1 1 auto;
	}

	/* Why an entry is disabled (add-deletion-cart, D6): under its label, aligned with it. */
	.detail {
		padding: 0 var(--bz-space-10) var(--bz-space-6)
			calc(var(--bz-space-10) + var(--bz-icon-14) + var(--bz-space-10));
		font-size: var(--bz-type-size-12);
		color: var(--bz-text-secondary);
	}

	kbd {
		font-size: var(--bz-type-size-12);
		font-weight: var(--bz-type-weight-medium);
		color: var(--bz-text-secondary);
	}
</style>
