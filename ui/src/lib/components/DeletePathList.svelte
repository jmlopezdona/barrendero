<!--
  List of paths to delete (add-deletion-dialog, D8), as in docs/design-hifi/03.42-borrar-confirmar.png:
  each full path in the monospace font on `bg.code` with its size on the right. `text` comes
  already shortened (cut in the middle, keeping the name); the full `path` is what screen readers
  read and what the tooltip shows. With many paths the list scrolls inside `dialog.list-max`.
  From add-suggestions-screen a row may also have a `title` above the path (one row per suggestion:
  «node_modules») and a `detail` after it («23 carpetas»); screen readers hear them too.
  From add-ai-drive-analysis (04.13) a titled row may have a `mark`: the `sparkles` icon in the
  accent before the title, and `mark` (e.g. «Sugerencia de Claude») for screen readers.
-->
<script lang="ts">
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import Icon from './Icon.svelte';

	type Item = {
		/** The full path. */
		path: string;
		/** What is shown, already shortened; the full path by default. */
		text?: string;
		/** Already formatted, e.g. «78,7 GB». */
		size: string;
		/** A name above the path, e.g. «node_modules» (add-suggestions-screen). */
		title?: string;
		/** After the path, e.g. «23 carpetas» (add-suggestions-screen). */
		detail?: string;
		/** A row of Claude, e.g. «Sugerencia de Claude» (add-ai-drive-analysis). */
		mark?: string;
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
	{#each items as item (`${item.title ?? ''}|${item.path}`)}
		<li title={item.path} class:titled={item.title !== undefined}>
			{#if item.title !== undefined}
				<span class="text" aria-hidden="true">
					<span class="title">
						{#if item.mark}<span class="mark"><Icon icon={Sparkles} size="14" /></span>{/if}
						{item.title}
					</span>
					<span class="path bz-mono">
						{item.text ?? item.path}{#if item.detail}<span class="detail">
								{` · ${item.detail}`}
							</span>{/if}
					</span>
				</span>
			{:else}
				<span class="path bz-mono" aria-hidden="true">{item.text ?? item.path}</span>
			{/if}
			<span class="visually-hidden">
				{[item.mark, item.title, item.path, item.detail, item.size].filter(Boolean).join(', ')}
			</span>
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

	.mark {
		display: inline-flex;
		margin-right: var(--bz-space-6);
		vertical-align: -0.125em;
		color: var(--bz-accent);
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

	li.titled {
		align-items: flex-start;
	}

	.text {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-3);
		min-width: 0;
	}

	.title {
		font-size: var(--bz-type-size-14);
		font-weight: var(--bz-type-weight-semibold);
		color: var(--bz-text-primary);
	}

	.path {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--bz-text-body);
	}

	.detail {
		color: var(--bz-text-secondary);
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
