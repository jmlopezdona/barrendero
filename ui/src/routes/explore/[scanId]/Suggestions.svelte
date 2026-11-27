<!--
  The Sugerencias screen (add-suggestions-screen, D1), as in docs/design-hifi/04-sugerencias-*.png
  and 04.1–04.4: the suggestions of the open scan by group, the Trash of the drive as its own card
  and the summary of what is selected. It is a view of the Explorer's route (`?view=suggestions`):
  it shares the Explorer's state, so the deletion dialog, the Trash dialog and the notices are the
  page's. Nothing is deleted here: «Revisar y borrar…» asks the page to open the confirmation.
  add-suggestion-exclusions (04.7, 04.8): each card says what its rule left out; a rule with
  nothing to delete is a card without a checkbox; «Ver los avisos del análisis» asks the page to
  open the scan notices.
-->
<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import {
		Button,
		Icon,
		SelectionSummary,
		Skeleton,
		SuggestionCard
	} from '#lib/components/index.ts';
	import type { Explorer } from '#lib/explore/state.svelte.ts';
	import { canEmpty } from '#lib/explore/trash.ts';
	import { formatBytes } from '#lib/format/size.ts';
	import { i18n } from '#lib/i18n/index.svelte.ts';
	import { groupsOf, onlySafe, selectNone, summaryOf } from '#lib/suggest/suggest.ts';

	type Props = {
		explorer: Explorer;
		os: 'macos' | 'windows';
		home: string | null;
		/** «En Papelera» as the drive bar of the Explorer counts it. */
		trashed: number;
		/** «Volver al explorador». */
		onback: () => void;
		/** «Revisar y borrar…»: the page opens the confirmation. */
		onreview: () => void;
		/** «Vaciar Papelera…»: the page opens its confirmation. */
		onempty: () => void;
		/** «Ver los avisos del análisis»: the page opens the scan notices. */
		onnotices: () => void;
	};

	let { explorer, os, home, trashed, onback, onreview, onempty, onnotices }: Props = $props();

	const t = $derived(i18n.t);
	const language = $derived(i18n.language);
	const s = $derived(t.suggest);
	const suggestions = $derived(explorer.suggestions);
	const items = $derived(suggestions.list?.items ?? []);
	const loading = $derived(suggestions.status === 'loading' && !suggestions.list);
	const failed = $derived(suggestions.status === 'error' && !suggestions.list);
	const none = $derived(!loading && !failed && items.length === 0);
	const groups = $derived(groupsOf(items, suggestions.selection, s, language, home));
	const trashName = $derived(t.os.trash[os]);
	const space = $derived(explorer.drive?.space);
	const summary = $derived(
		summaryOf(
			items,
			suggestions.selection,
			space ? { available: space.availableBytes, trash: trashed, trashName } : undefined,
			s,
			language
		)
	);
	/** The Trash card: something in it, or it cannot be read (D7). */
	const trash = $derived(explorer.trash);
	const showTrash = $derived(!loading && canEmpty(trash));

	let title = $state<HTMLHeadingElement>();

	/** The page moves the focus here when the screen opens. */
	export function focusTitle() {
		title?.focus();
	}
</script>

<div class="suggestions" data-testid="suggestions">
	<header class="intro">
		<button type="button" class="back" onclick={onback} data-testid="suggestions-back">
			<Icon icon={ChevronLeft} size="14" />
			<span>{s.back}</span>
		</button>
		<h1 class="title bz-type-title-1" tabindex="-1" bind:this={title}>{s.title}</h1>
		<p class="lead">{s.intro(s.osName[os])}</p>
	</header>

	<div class="layout">
		<div class="list" class:narrow={none || failed}>
			{#if loading}
				<div
					class="loading"
					aria-busy="true"
					aria-label={s.loading}
					data-testid="suggestions-loading"
				>
					{#each [0, 1, 2] as row (row)}
						<Skeleton variant="suggestion" />
					{/each}
				</div>
			{:else if failed}
				<section
					class="message"
					aria-labelledby="suggestions-error"
					data-testid="suggestions-error"
				>
					<h2 class="message-title" id="suggestions-error">{s.errorTitle}</h2>
					{#if suggestions.error?.code === 'failed'}
						<p class="detail bz-mono">{suggestions.error.detail}</p>
					{/if}
					<div><Button onclick={() => suggestions.load()}>{t.common.retry}</Button></div>
				</section>
			{:else if none}
				<section class="message" aria-labelledby="suggestions-none" data-testid="suggestions-none">
					<Icon icon={CircleCheck} size="24" />
					<h2 class="message-title" id="suggestions-none">{s.emptyTitle}</h2>
					<p class="secondary">{s.emptyText}</p>
					<div><Button onclick={onback}>{s.back}</Button></div>
				</section>
			{:else}
				{#each groups as group (group.group)}
					<section class="group" aria-labelledby="group-{group.group}" data-group={group.group}>
						<div class="group-head">
							<h2 class="group-name" id="group-{group.group}">{group.name}</h2>
							<span class="group-total bz-mono">{group.total}</span>
						</div>
						{#each group.cards as card (card.rule)}
							<SuggestionCard
								data-rule={card.rule}
								title={card.title}
								safety={card.safety}
								badge={card.badge}
								path={card.path}
								pathText={card.pathText}
								explanation={card.explanation}
								size={card.size}
								checked={card.checked}
								onchange={(checked) => suggestions.toggle(card.rule, checked)}
								blocked={card.blocked}
								excluded={card.excludedText}
								actionLabel={card.action === 'notices' ? s.excluded.notices : undefined}
								onaction={onnotices}
							/>
						{/each}
					</section>
				{/each}
			{/if}

			{#if showTrash && trash}
				<section class="group" aria-labelledby="group-trash" data-testid="suggestions-trash">
					<div class="group-head">
						<h2 class="group-name" id="group-trash">{trashName}</h2>
					</div>
					<div class="card trash">
						<Icon icon={Trash2} size="18" />
						<div class="trash-body">
							<span class="trash-title">{trashName}</span>
							<span class="trash-text">
								{trash.state.status === 'noAccess'
									? s.trash.noAccess(trashName, t.os.fileManager[os])
									: s.trash.text(trashName)}
							</span>
							<div>
								<Button
									size="dense"
									loading={explorer.openingEmpty}
									disabled={explorer.busy}
									onclick={onempty}
								>
									{t.explore.deletion.emptyOpen(trashName)}
								</Button>
							</div>
						</div>
						{#if trash.state.status === 'available'}
							<span class="trash-size bz-mono">
								{formatBytes(trash.state.totalBytes, language)}
							</span>
						{/if}
					</div>
				</section>
			{/if}
		</div>

		{#if !none && !failed}
			<div class="side">
				<SelectionSummary
					data-testid="suggestions-summary"
					label={s.summary.label}
					heading={s.summary.heading}
					total={summary.total}
					detail={loading ? s.summary.searching : summary.detail}
					empty={summary.empty}
					busy={loading}
					secondary={[
						{
							label: s.summary.onlySafe,
							onclick: () => suggestions.setSelection(onlySafe(items, suggestions.selection))
						},
						{
							label: s.summary.none,
							onclick: () => suggestions.setSelection(selectNone(items, suggestions.selection))
						}
					]}
					primary={{
						label: s.summary.review,
						disabled: summary.empty || explorer.busy,
						onclick: onreview
					}}
					note={s.summary.note}
				/>
			</div>
		{/if}
	</div>
</div>

<style>
	.suggestions {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-24);
		padding: var(--bz-space-8) var(--bz-space-16) 0;
	}

	.intro {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--bz-space-8);
	}

	.back {
		display: flex;
		align-items: center;
		gap: var(--bz-space-6);
		min-height: var(--bz-target-dense);
		padding: 0;
		border: none;
		background: none;
		color: var(--bz-text-secondary);
		font: inherit;
		font-size: var(--bz-type-size-14);
		cursor: pointer;
	}

	.back:hover {
		color: var(--bz-text-primary);
	}

	.title {
		margin: 0;
	}

	.lead {
		max-width: var(--bz-suggest-list-min);
		margin: 0;
		font-size: var(--bz-type-size-14);
		line-height: var(--bz-type-line-height-normal);
		color: var(--bz-text-secondary);
	}

	.layout {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: var(--bz-space-24);
	}

	.list {
		display: flex;
		flex: 999 1 var(--bz-suggest-list-min);
		flex-direction: column;
		gap: var(--bz-space-24);
		min-width: 0;
	}

	.list.narrow {
		max-width: var(--bz-suggest-empty-max);
	}

	.side {
		flex: 1 1 var(--bz-suggest-summary-min);
	}

	.loading,
	.group {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-10);
	}

	.group-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--bz-space-8);
	}

	.group-name {
		margin: 0;
		font-size: var(--bz-type-size-13);
		font-weight: var(--bz-type-weight-semibold);
		letter-spacing: var(--bz-type-tracking-wide);
		text-transform: uppercase;
		color: var(--bz-text-secondary);
	}

	.group-total {
		font-size: var(--bz-type-size-13);
		color: var(--bz-text-secondary);
	}

	.card {
		padding: var(--bz-space-16) var(--bz-space-18);
		border: var(--bz-stroke-1) solid var(--bz-border);
		border-radius: var(--bz-radius-12);
		background: var(--bz-bg-surface);
	}

	.trash {
		display: flex;
		align-items: flex-start;
		gap: var(--bz-space-14);
		color: var(--bz-text-secondary);
	}

	.trash-body {
		display: flex;
		flex: 1 1 auto;
		flex-direction: column;
		gap: var(--bz-space-6);
		min-width: 0;
	}

	.trash-title {
		font-size: var(--bz-type-size-15);
		font-weight: var(--bz-type-weight-semibold);
		color: var(--bz-text-primary);
	}

	.trash-text {
		font-size: var(--bz-type-size-13);
		line-height: var(--bz-type-line-height-snug);
		color: var(--bz-text-body);
	}

	.trash-size {
		flex: 0 0 auto;
		font-size: var(--bz-type-size-16);
		font-weight: var(--bz-type-weight-semibold);
		color: var(--bz-text-primary);
	}

	.message {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--bz-space-12);
		padding: var(--bz-space-28);
		border: var(--bz-stroke-1) solid var(--bz-border);
		border-radius: var(--bz-radius-16);
		background: var(--bz-bg-surface);
		color: var(--bz-text-secondary);
	}

	.message-title {
		margin: 0;
		font-size: var(--bz-type-size-18);
		font-weight: var(--bz-type-weight-semibold);
		color: var(--bz-text-primary);
	}

	.secondary {
		margin: 0;
		font-size: var(--bz-type-size-14);
		line-height: var(--bz-type-line-height-normal);
	}

	.detail {
		margin: 0;
		font-size: var(--bz-type-size-12);
		color: var(--bz-text-secondary);
	}
</style>
