<!--
  Cleanup suggestion card (add-suggestions-screen, D8), as in docs/design-hifi/04-sugerencias-macos.png:
  a checkbox, the title, the «Seguro» / «Revisar» badge, the folder in the monospace font (cut in
  the middle by whoever passes `pathText`, full in the `title`), an optional explanation and the
  size. The whole card toggles the checkbox; its accessible name is the title, and the badge, the
  folder and the size are its description. Presentational: texts arrive formatted, the change is
  reported with `onchange`.
-->
<script lang="ts">
	import Badge from './Badge.svelte';
	import Checkbox from './Checkbox.svelte';

	type Props = {
		/** «Xcode DerivedData», «node_modules (23 carpetas)». */
		title: string;
		safety: 'safe' | 'review';
		/** «Seguro» / «Revisar». */
		badge: string;
		/** The full folder: in the `title` and for screen readers. */
		path: string;
		/** What is shown, already shortened; the full path by default. */
		pathText?: string;
		explanation?: string;
		/** Already formatted, e.g. «41,2 GB». */
		size: string;
		checked: boolean;
		onchange: (checked: boolean) => void;
		[key: `data-${string}`]: unknown;
	};

	let {
		title,
		safety,
		badge,
		path,
		pathText,
		explanation,
		size,
		checked,
		onchange,
		...rest
	}: Props = $props();

	const id = $props.id();
</script>

<div class="suggestion" class:checked {...rest}>
	<Checkbox
		{checked}
		aria-labelledby="{id}-title"
		aria-describedby="{id}-description"
		onchange={(event) => onchange(event.currentTarget.checked)}
	>
		<span class="body">
			<span class="heading">
				<span class="title" id="{id}-title">{title}</span>
				<Badge variant={safety}>{badge}</Badge>
			</span>
			<span class="path bz-mono" title={path}>{pathText ?? path}</span>
			{#if explanation}<span class="explanation">{explanation}</span>{/if}
		</span>
		<span class="size bz-mono">{size}</span>
		<span class="visually-hidden" id="{id}-description">{badge}, {path}, {size}</span>
	</Checkbox>
</div>

<style>
	.suggestion {
		border: var(--bz-stroke-1) solid var(--bz-border);
		border-radius: var(--bz-radius-12);
		background: var(--bz-bg-surface);
		transition-property: border-color;
		transition-duration: var(--bz-motion-fast-duration);
	}

	.suggestion:hover {
		border-color: var(--bz-border-hover);
	}

	.suggestion.checked {
		border-color: var(--bz-accent-border-strong);
	}

	/* The checkbox's label is the whole card, so a click anywhere toggles it. */
	.suggestion > :global(.checkbox) {
		display: flex;
		align-items: flex-start;
		gap: var(--bz-space-14);
		width: 100%;
		padding: var(--bz-space-16) var(--bz-space-18);
		box-sizing: border-box;
	}

	.suggestion > :global(.checkbox) > :global(input) {
		margin-top: var(--bz-space-2);
	}

	.body {
		display: flex;
		flex: 1 1 auto;
		flex-direction: column;
		gap: var(--bz-space-6);
		min-width: 0;
	}

	.heading {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--bz-space-8) var(--bz-space-10);
	}

	.title {
		font-size: var(--bz-type-size-15);
		font-weight: var(--bz-type-weight-semibold);
		color: var(--bz-text-primary);
	}

	.path {
		overflow: hidden;
		font-size: var(--bz-type-size-12);
		color: var(--bz-text-secondary);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.explanation {
		font-size: var(--bz-type-size-13);
		line-height: var(--bz-type-line-height-snug);
		color: var(--bz-text-body);
	}

	.size {
		flex: 0 0 auto;
		font-size: var(--bz-type-size-16);
		font-weight: var(--bz-type-weight-semibold);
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
