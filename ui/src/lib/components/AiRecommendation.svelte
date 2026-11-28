<!--
  AiRecommendation (add-ai-folder-explain, D10): one of Claude's recommendations in the report of
  «¿Qué es esto?» (08.2-informe.png): the folder (cut in the middle by whoever passes `pathText`,
  whole in the `title`), its size, the action (none when it is just «review»), the «Seguro» /
  «Revisar» badge, a padlock if it is protected, and the reason. Presentational: texts already
  formatted, the folder is a button that goes to it in the Explorer. It has no checkbox and no
  way to mark: the AI never marks or deletes (RF-AI-3).
-->
<script lang="ts">
	import Lock from '@lucide/svelte/icons/lock';
	import Badge from './Badge.svelte';
	import Icon from './Icon.svelte';

	type Props = {
		/** The whole folder, for the `title`. */
		path: string;
		/** The folder as shown, cut in the middle if it is long. */
		pathText?: string;
		sizeText: string;
		/** «Vaciar su contenido», «Conservar»…; `null` when the badge says it all («Revisar»). */
		actionLabel: string | null;
		safety: 'safe' | 'review';
		safetyLabel: string;
		/** «Protegida», if it is. */
		protectedLabel?: string | null;
		reason: string;
		/** Accessible name of the folder's button: «Ir a esta carpeta en el Explorador». */
		goToLabel: string;
		ongo?: () => void;
	};

	let {
		path,
		pathText,
		sizeText,
		actionLabel,
		safety,
		safetyLabel,
		protectedLabel = null,
		reason,
		goToLabel,
		ongo
	}: Props = $props();
</script>

<li class="recommendation" data-testid="ai-recommendation">
	<div class="top">
		<button
			type="button"
			class="path bz-mono"
			title={path}
			aria-label={`${goToLabel}: ${path}`}
			onclick={() => ongo?.()}
		>
			{pathText ?? path}
		</button>
		<span class="size bz-mono">{sizeText}</span>
	</div>
	<div class="labels">
		{#if actionLabel}<span class="action">{actionLabel}</span>{/if}
		<Badge variant={safety} size="small">{safetyLabel}</Badge>
		{#if protectedLabel}
			<span class="locked"><Icon icon={Lock} size="12" />{protectedLabel}</span>
		{/if}
	</div>
	<p class="reason">{reason}</p>
</li>

<style>
	.recommendation {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-6);
		padding: var(--bz-space-12) var(--bz-space-14);
		border-radius: var(--bz-radius-10);
		border: var(--bz-stroke-1) solid var(--bz-border);
		list-style: none;
	}

	.top {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: var(--bz-space-12);
		min-width: 0;
	}

	.path {
		min-width: 0;
		padding: 0;
		border: none;
		background: transparent;
		color: var(--bz-text-primary);
		font-size: var(--bz-type-size-13);
		font-weight: var(--bz-type-weight-medium);
		text-align: left;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		cursor: pointer;
	}

	.path:hover {
		text-decoration: underline;
	}

	.path:focus-visible {
		border-radius: var(--bz-radius-4);
	}

	.size {
		flex: none;
		font-size: var(--bz-type-size-13);
		font-weight: var(--bz-type-weight-medium);
	}

	.labels {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--bz-space-8);
	}

	.action {
		font-size: var(--bz-type-size-13);
		font-weight: var(--bz-type-weight-semibold);
		color: var(--bz-text-primary);
	}

	.locked {
		display: inline-flex;
		align-items: center;
		gap: var(--bz-space-4);
		font-size: var(--bz-type-size-12);
		color: var(--bz-text-secondary);
	}

	.reason {
		margin: 0;
		font-size: var(--bz-type-size-13);
		line-height: var(--bz-type-line-height-snug);
		color: var(--bz-text-secondary);
	}
</style>
