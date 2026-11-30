<!--
  Folder row (add-folder-panel, D6): one child of the Explorer's focus in the panel's list. A
  colour swatch (the name of a `kind.*` token), the name cut with an ellipsis, the size and a thin
  bar with its share of the focus; optionally a dimmed look («Otros ficheros»), the selected
  state, and on the right a decorative folder or file icon (update-panel-navigation, D1). Without
  `icon` the place stays empty, so that the size and the bar line up with the other rows.

  The row itself is the `option` of the screen's `listbox` (roving tabindex: the screen gives
  `tabindex` and handles the keys). It has no buttons: a click on an `openable` row reports
  `onopen` (the folder is entered, as with Intro), and on any other row `onselect`.
  With `lockLabel` the row is protected (add-protected-paths, D7): a padlock after the name that
  is never cut with it. `trailing` takes anything else after the name.

  On the left, the place of the checkbox is always kept (add-deletion-cart, D4): with `mark` the
  row shows a checkbox there, outside the `option`, so its click never selects or opens the row.
  It is out of the tab order: the list marks with Espacio on the row. `marked` strikes the name
  through.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import FileIcon from '@lucide/svelte/icons/file';
	import FolderIcon from '@lucide/svelte/icons/folder';
	import Lock from '@lucide/svelte/icons/lock';
	import Checkbox from './Checkbox.svelte';
	import Icon from './Icon.svelte';

	type Props = {
		/** Token of the swatch and bar colour, e.g. `kind.cache`. */
		color: string;
		name: string;
		/** Already formatted («530 GB»). */
		size: string;
		/** Share of the focus, 0–1; clamped. */
		fraction: number;
		/** Accessible name of the row, e.g. «Fichero entrevista-completa.mov, 12,1 GB». */
		label: string;
		/** Decorative icon on the right; without it the place stays empty. */
		icon?: 'folder' | 'file';
		/** A click opens the row (`onopen`) instead of selecting it (`onselect`). */
		openable?: boolean;
		/** Dimmed («Otros ficheros»). */
		dim?: boolean;
		selected?: boolean;
		/** `0` for the one row of the list that takes the tab, `-1` for the rest. */
		tabindex?: 0 | -1;
		/** Accessible name and tooltip of the padlock («Protegida»); without it, no padlock. */
		lockLabel?: string;
		onselect?: () => void;
		onopen?: () => void;
		oncontextmenu?: (event: MouseEvent) => void;
		onkeydown?: (event: KeyboardEvent) => void;
		/** The checkbox on the left; without it, its place stays empty («Otros ficheros»). */
		mark?: {
			checked: boolean;
			disabled?: boolean;
			/** Accessible name («Marcar Caches para borrar»). */
			label: string;
			ontoggle: () => void;
		};
		/** Marked for deletion: the name is struck through. */
		marked?: boolean;
		/** After the name (and the padlock). */
		trailing?: Snippet;
		[key: `data-${string}`]: unknown;
	};

	let {
		color,
		name,
		size,
		fraction,
		label,
		icon,
		openable = false,
		dim = false,
		selected = false,
		tabindex = -1,
		lockLabel,
		onselect,
		onopen,
		oncontextmenu,
		onkeydown,
		mark,
		marked = false,
		trailing,
		...rest
	}: Props = $props();

	const width = $derived(Number.isFinite(fraction) ? Math.min(Math.max(fraction, 0), 1) * 100 : 0);
	/** `kind.cache` → `--bz-kind-cache`. */
	const fill = $derived(`var(--bz-${color.replaceAll('.', '-')})`);
</script>

<li class="row" class:selected role="none" {...rest}>
	<span class="mark" data-testid="mark">
		{#if mark}
			<Checkbox
				checked={mark.checked}
				disabled={mark.disabled}
				aria-label={mark.label}
				tabindex={-1}
				onclick={(event) => event.stopPropagation()}
				onchange={() => mark.ontoggle()}
			/>
		{/if}
	</span>
	<div
		class="option"
		role="option"
		aria-selected={selected}
		aria-label={label}
		{tabindex}
		onclick={() => (openable ? onopen?.() : onselect?.())}
		{oncontextmenu}
		{onkeydown}
	>
		<span class="line">
			<span class="name" class:dim>
				<span class="swatch" aria-hidden="true" style:background={fill}></span>
				<span class="text" class:marked title={name}>{name}</span>
				{#if lockLabel}
					<span class="lock" title={lockLabel} data-testid="lock">
						<Icon icon={Lock} size="12" label={lockLabel} />
					</span>
				{/if}
				{#if trailing}{@render trailing()}{/if}
			</span>
			<span class="size bz-mono">{size}</span>
		</span>
		<span class="track" aria-hidden="true">
			<span class="fill" style:width={`${width}%`} style:background={fill}></span>
		</span>
	</div>
	<!-- Decorative: the row's accessible name already says whether it is a file. -->
	<span class="kind-icon" aria-hidden="true" data-icon={icon}>
		{#if icon}<Icon icon={icon === 'file' ? FileIcon : FolderIcon} size="14" />{/if}
	</span>
</li>

<style>
	.row {
		display: flex;
		align-items: center;
		gap: var(--bz-space-10);
		min-height: var(--bz-target-min);
		padding: var(--bz-space-6) var(--bz-space-8) var(--bz-space-6) var(--bz-space-10);
		border-radius: var(--bz-radius-8);
		list-style: none;
	}

	.row:hover {
		background: var(--bz-bg-row-hover);
	}

	.row.selected {
		background: var(--bz-bg-raised);
	}

	/* Not after a click: see lib/focus/modality.ts (improve-dialog-close-and-focus, D7). */
	:global(html:not([data-input='pointer'])) .row:has(> .option:focus-visible) {
		box-shadow: var(--bz-shadow-row-focus);
	}

	.option {
		display: flex;
		flex: 1 1 auto;
		flex-direction: column;
		gap: var(--bz-space-4);
		min-width: 0;
		cursor: pointer;
		outline: none;
	}

	.line {
		display: flex;
		justify-content: space-between;
		gap: var(--bz-space-8);
		font-size: var(--bz-type-size-14);
		color: var(--bz-text-primary);
	}

	.name {
		display: flex;
		align-items: center;
		gap: var(--bz-space-6);
		min-width: 0;
	}

	.name.dim {
		opacity: var(--bz-opacity-other);
	}

	.selected .text {
		font-weight: var(--bz-type-weight-semibold);
	}

	.text.marked {
		text-decoration: line-through;
	}

	.mark {
		display: inline-flex;
		flex: none;
		align-items: center;
		width: var(--bz-control-check);
	}

	.swatch {
		flex: none;
		width: var(--bz-row-swatch);
		height: var(--bz-row-swatch);
		border-radius: var(--bz-radius-2);
	}

	.kind-icon {
		display: inline-flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: var(--bz-target-dense);
		height: var(--bz-target-dense);
		color: var(--bz-text-secondary);
	}

	.lock {
		display: inline-flex;
		flex: none;
		color: var(--bz-text-secondary);
	}

	.text {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.size {
		flex: none;
		font-size: var(--bz-type-size-13);
	}

	.track {
		display: block;
		height: var(--bz-row-bar);
		border-radius: var(--bz-radius-2);
		background: var(--bz-border);
	}

	.fill {
		display: block;
		height: 100%;
		border-radius: var(--bz-radius-2);
		transition: width var(--bz-motion-resize-duration) var(--bz-motion-resize-easing);
	}

	@media (prefers-reduced-motion: reduce) {
		.fill {
			transition: none;
		}
	}
</style>
