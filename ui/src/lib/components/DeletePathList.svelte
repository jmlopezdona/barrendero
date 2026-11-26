<!--
  List of paths to delete (add-deletion-dialog, D8), as in docs/design-hifi/03.42-borrar-confirmar.png:
  each full path in the monospace font on `bg.code` with its size on the right. `text` comes
  already shortened (cut in the middle, keeping the name); the full `path` is what screen readers
  read and what the tooltip shows. With many paths the list scrolls inside `dialog.list-max`.
-->
<script lang="ts">
	type Item = {
		/** The full path. */
		path: string;
		/** What is shown, already shortened; the full path by default. */
		text?: string;
		/** Already formatted, e.g. «78,7 GB». */
		size: string;
	};

	type Props = {
		/** Accessible name of the list, e.g. «Elementos que se van a borrar». */
		label: string;
		items: Item[];
		/** Dimmed while the deletion runs. */
		dim?: boolean;
		[key: `data-${string}`]: unknown;
	};

	let { label, items, dim = false, ...rest }: Props = $props();
</script>

<ul class="list" class:dim aria-label={label} {...rest}>
	{#each items as item (item.path)}
		<li title={item.path}>
			<span class="path bz-mono" aria-hidden="true">{item.text ?? item.path}</span>
			<span class="visually-hidden">{item.path}, {item.size}</span>
			<span class="size bz-mono" aria-hidden="true">{item.size}</span>
		</li>
	{/each}
</ul>

<style>
	.list {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-2);
		max-height: var(--bz-dialog-list-max);
		margin: 0;
		padding: 0;
		overflow-y: auto;
		list-style: none;
		border-radius: var(--bz-radius-10);
		background: var(--bz-bg-code);
	}

	.list.dim {
		opacity: var(--bz-opacity-dim);
	}

	li {
		display: flex;
		justify-content: space-between;
		gap: var(--bz-space-12);
		padding: var(--bz-space-10) var(--bz-space-14);
		font-size: var(--bz-type-size-13);
	}

	.path {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--bz-text-body);
	}

	.size {
		flex: 0 0 auto;
		color: var(--bz-text-primary);
	}

	.visually-hidden {
		position: absolute;
		width: var(--bz-stroke-1);
		height: var(--bz-stroke-1);
		margin: 0;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
