<!--
  Cleanup suggestion card (add-suggestions-screen, D8), as in docs/design-hifi/04-sugerencias-macos.png:
  a checkbox, the title, the «Seguro» / «Revisar» badge, the folder in the monospace font (cut in
  the middle by whoever passes `pathText`, full in the `title`), an optional explanation and the
  size. The whole card toggles the checkbox; its accessible name is the title, and the badge, the
  folder and the size are its description. Presentational: texts arrive formatted, the change is
  reported with `onchange`.

  add-suggestion-exclusions (docs/design-hifi/04.7-excluidas.png): `excluded` is a line of what
  the rule left out, in `text.secondary` with a decorative warning icon, and part of the
  description of the checkbox; `actionLabel` / `onaction`, a link at its end. The link lives
  outside the checkbox's label, so activating it never toggles the card. `blocked` is the card of
  a rule that cannot be suggested: no checkbox nor size, title and badge dimmed, a decorative
  «ban» icon in place of the checkbox; only the link takes the focus.

  add-ai-drive-analysis (docs/design-hifi/04.11-claude-informe.png): with `source="claude"` the card
  is a recommendation of Claude. The title is the folder's name, `explanation` is Claude's reason
  and `verb` («Borrar», «Vaciar su contenido»…) goes before it in bold. Blocked, it keeps its size
  (dimmed) and its icon is a padlock (`locked`: protected, «Protegida: no se puede borrar» as the
  `verb`) or an «info» circle (advice: «Conservar», «Mover a otro disco»). It is never checked
  unless the user checks it: that is up to whoever passes `checked`.
-->
<script lang="ts">
	import Ban from '@lucide/svelte/icons/ban';
	import Info from '@lucide/svelte/icons/info';
	import LockKeyhole from '@lucide/svelte/icons/lock-keyhole';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import Badge from './Badge.svelte';
	import Checkbox from './Checkbox.svelte';
	import Icon from './Icon.svelte';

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
		/** Already formatted, e.g. «41,2 GB». Not shown when `blocked`. */
		size: string;
		checked: boolean;
		onchange: (checked: boolean) => void;
		/** What the rule left out: «Sin contar 12 carpetas sin permiso». */
		excluded?: string;
		/** A link at the end of `excluded`: «Ver los avisos del análisis». */
		actionLabel?: string;
		onaction?: () => void;
		/** Nothing to delete: no checkbox nor size, `excluded` says why. */
		blocked?: boolean;
		/** `claude`: a recommendation of Claude for the drive (add-ai-drive-analysis). */
		source?: 'rules' | 'claude';
		/** Before the explanation, in bold: «Borrar», «Protegida: no se puede borrar». */
		verb?: string;
		/** Blocked for being protected: a padlock instead of the «info» circle (Claude). */
		locked?: boolean;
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
		excluded,
		actionLabel,
		onaction,
		blocked = false,
		source = 'rules',
		verb,
		locked = false,
		...rest
	}: Props = $props();

	const claude = $derived(source === 'claude');
	const blockedIcon = $derived(claude ? (locked ? LockKeyhole : Info) : Ban);
	const joiner = $derived(verb && explanation ? ' · ' : '');

	const id = $props.id();
</script>

{#snippet heading()}
	<span class="heading">
		<span class="title" id="{id}-title">{title}</span>
		<Badge variant={blocked ? 'neutral' : safety}>{badge}</Badge>
	</span>
	<span class="path bz-mono" title={path}>{pathText ?? path}</span>
	{#if explanation || verb}
		<span class="explanation">
			{#if verb}<strong class="verb">{verb}</strong>{/if}{joiner}{explanation ?? ''}
		</span>
	{/if}
{/snippet}

{#snippet excludedLine()}
	{#if excluded}
		<span class="excluded">
			<Icon icon={TriangleAlert} size="14" />
			<span>{excluded}</span>
			{#if actionLabel}
				<button type="button" class="action" onclick={() => onaction?.()}>{actionLabel}</button>
			{/if}
		</span>
	{/if}
{/snippet}

<div
	class="suggestion"
	class:checked={checked && !blocked}
	class:blocked
	class:claude
	data-source={source}
	{...rest}
>
	{#if blocked}
		<div class="row">
			<span class="lead"><Icon icon={blockedIcon} size="18" /></span>
			<span class="body">
				{@render heading()}
				{@render excludedLine()}
			</span>
			{#if claude}<span class="size bz-mono">{size}</span>{/if}
		</div>
	{:else}
		<Checkbox
			{checked}
			aria-labelledby="{id}-title"
			aria-describedby="{id}-description"
			onchange={(event) => onchange(event.currentTarget.checked)}
		>
			<span class="body">
				{@render heading()}
			</span>
			<span class="size bz-mono">{size}</span>
			<span class="visually-hidden" id="{id}-description">
				{badge}, {path}, {size}{excluded ? `. ${excluded}` : ''}
			</span>
		</Checkbox>
		{#if excluded}
			<div class="after">{@render excludedLine()}</div>
		{/if}
	{/if}
</div>

<style>
	.suggestion {
		border: var(--bz-stroke-1) solid var(--bz-border);
		border-radius: var(--bz-radius-12);
		background: var(--bz-bg-surface);
		transition-property: border-color;
		transition-duration: var(--bz-motion-fast-duration);
	}

	.suggestion:not(.blocked):hover {
		border-color: var(--bz-border-hover);
	}

	.suggestion.checked {
		border-color: var(--bz-accent-border-strong);
	}

	/* The checkbox's label is the whole card, so a click anywhere toggles it. */
	.suggestion > :global(.checkbox),
	.row {
		display: flex;
		align-items: flex-start;
		gap: var(--bz-space-14);
		width: 100%;
		padding: var(--bz-space-16) var(--bz-space-18);
		box-sizing: border-box;
	}

	.suggestion > :global(.checkbox) > :global(input),
	.lead {
		margin-top: var(--bz-space-2);
	}

	.lead {
		color: var(--bz-text-secondary);
	}

	/* The line of what was left out, under the explanation, out of the checkbox's label. */
	.suggestion:has(.after) > :global(.checkbox) {
		padding-bottom: 0;
	}

	.after {
		padding: var(--bz-space-6) var(--bz-space-18) var(--bz-space-16)
			calc(var(--bz-space-18) + var(--bz-control-check) + var(--bz-space-14));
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

	.blocked .title {
		color: var(--bz-text-secondary);
	}

	.blocked :global(.badge) {
		color: var(--bz-text-secondary);
	}

	.path {
		overflow: hidden;
		font-size: var(--bz-type-size-12);
		color: var(--bz-text-secondary);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.verb {
		font-weight: var(--bz-type-weight-semibold);
		color: var(--bz-text-primary);
	}

	.explanation {
		font-size: var(--bz-type-size-13);
		line-height: var(--bz-type-line-height-snug);
		color: var(--bz-text-body);
	}

	.excluded {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--bz-space-4) var(--bz-space-8);
		font-size: var(--bz-type-size-13);
		line-height: var(--bz-type-line-height-snug);
		color: var(--bz-text-secondary);
	}

	.action {
		padding: 0;
		border: none;
		background: none;
		color: var(--bz-accent);
		font: inherit;
		font-weight: var(--bz-type-weight-medium);
		text-decoration: underline;
		cursor: pointer;
	}

	.action:hover {
		color: var(--bz-accent-hover);
	}

	.size {
		flex: 0 0 auto;
		font-size: var(--bz-type-size-16);
		font-weight: var(--bz-type-weight-semibold);
		color: var(--bz-text-primary);
	}

	.blocked .size {
		color: var(--bz-text-secondary);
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
