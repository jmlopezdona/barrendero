<!--
  Path box (add-scan-progress, D8): folder icon and a path in the monospace font on `bg.code`,
  on one line that never overflows. `text` comes already shortened (e.g. cut in the middle); the
  full `path` is what screen readers read and what the tooltip shows.
-->
<script lang="ts">
	import Folder from '@lucide/svelte/icons/folder';
	import Icon from './Icon.svelte';

	type Props = {
		/** The full path. */
		path: string;
		/** What is shown, already shortened; the full path by default. */
		text?: string;
		label?: string;
		[key: `data-${string}`]: unknown;
	};

	let { path, text, label, ...rest }: Props = $props();
</script>

<div class="box" title={path} {...rest}>
	<Icon icon={Folder} size="14" />
	<span class="text bz-mono" aria-hidden="true">{text ?? path}</span>
	<span class="visually-hidden">{label ? `${label}: ${path}` : path}</span>
</div>

<style>
	.box {
		display: flex;
		align-items: center;
		gap: var(--bz-space-10);
		min-width: 0;
		padding: var(--bz-space-10) var(--bz-space-14);
		border-radius: var(--bz-radius-8);
		background: var(--bz-bg-code);
		color: var(--bz-text-secondary);
	}

	.text {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--bz-type-size-13);
		color: var(--bz-text-body);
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
