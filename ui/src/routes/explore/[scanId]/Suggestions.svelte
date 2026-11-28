<!--
  The Sugerencias screen (add-suggestions-screen, D1), as in docs/design-hifi/04-sugerencias-*.png
  and 04.1–04.4: the suggestions of the open scan by group, the Trash of the drive as its own card
  and the summary of what is selected. It is a view of the Explorer's route (`?view=suggestions`):
  it shares the Explorer's state, so the deletion dialog, the Trash dialog and the notices are the
  page's. Nothing is deleted here: «Revisar y borrar…» asks the page to open the confirmation.
  add-suggestion-exclusions (04.7, 04.8): each card says what its rule left out; a rule with
  nothing to delete is a card without a checkbox; «Ver los avisos del análisis» asks the page to
  open the scan notices.
  add-ai-drive-analysis (04.9–04.14, D6, D7): the section «Sugerencias de Claude» after the rule
  groups and before the Trash, with the AI on or a saved analysis. Its cards share the selection,
  the summary and the confirmation, but Claude's are never selected unless the user does it. The
  analysis lives in the Explorer (`explorer.claude`): it keeps running when the screen is left.
-->
<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import Info from '@lucide/svelte/icons/info';
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { onMount } from 'svelte';
	import {
		Button,
		Dialog,
		Icon,
		Notice,
		ProgressBar,
		SelectionSummary,
		Skeleton,
		SuggestionCard
	} from '#lib/components/index.ts';
	import { aiAgo, errorView, modelLabel, modelName } from '#lib/ai/report.ts';
	import { formatCount, formatElapsed } from '#lib/format/number.ts';
	import type { AiSettings } from '#lib/ipc/types.ts';
	import type { Explorer } from '#lib/explore/state.svelte.ts';
	import { canEmpty } from '#lib/explore/trash.ts';
	import { formatBytes } from '#lib/format/size.ts';
	import { i18n } from '#lib/i18n/index.svelte.ts';
	import {
		claudeCardsOf,
		groupsOf,
		onlySafe,
		selectNone,
		summaryOf
	} from '#lib/suggest/suggest.ts';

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
		/** The AI settings (add-ai-drive-analysis); `null` until known. */
		ai: AiSettings | null;
		/** «¿Qué es esto?» is running: the analysis of the drive waits (one query at a time). */
		aiBusy: boolean;
		/** «Abrir Ajustes» of an error of Claude Code. */
		onopensettings: () => void;
	};

	let {
		explorer,
		os,
		home,
		trashed,
		onback,
		onreview,
		onempty,
		onnotices,
		ai,
		aiBusy,
		onopensettings
	}: Props = $props();

	const t = $derived(i18n.t);
	const language = $derived(i18n.language);
	const s = $derived(t.suggest);
	const suggestions = $derived(explorer.suggestions);
	const items = $derived(suggestions.list?.items ?? []);
	const loading = $derived(suggestions.status === 'loading' && !suggestions.list);
	const failed = $derived(suggestions.status === 'error' && !suggestions.list);
	const none = $derived(!loading && !failed && items.length === 0);
	const groups = $derived(groupsOf(items, suggestions.selection, s, language, home));
	// Claude's analysis of the drive (add-ai-drive-analysis).
	const claude = $derived(explorer.claude);
	const recs = $derived(claude.report?.recommendations ?? []);
	const cards = $derived(claudeCardsOf(recs, suggestions.selection, t, language, home));
	const dt = $derived(t.ai.drive);
	/** With the AI on, or a saved analysis to show (D6). */
	const showClaude = $derived(
		!loading && !failed && claude.loaded && (ai?.enabled === true || claude.report !== null)
	);
	const claudeError = $derived(claude.error ? errorView(t, claude.error, os === 'windows') : null);
	const claudeTotal = $derived(
		formatBytes(
			recs
				.filter((r) => !cards.find((c) => c.node === r.node)?.blocked)
				.reduce((n, r) => n + r.bytes, 0),
			language
		)
	);
	const dropped = $derived.by(() => {
		const report = claude.report;
		if (!report) return null;
		const rules = report.droppedRuleOverlap;
		const gone = report.droppedNotInScan;
		if (rules + gone === 0) return null;
		return dt.dropped(rules, gone, formatCount(rules, language), formatCount(gone, language));
	});
	const stale = $derived.by(() => {
		const drift = claude.report?.driftBytes;
		if (drift == null) return null;
		return dt.stale(formatBytes(Math.abs(drift), language), drift > 0);
	});
	/** «Ver lo que se envió»: the JSON of the saved analysis, in a dialog. */
	let sentJson = $state<string | null>(null);

	function analyze() {
		if (ai) void claude.analyze(ai.model);
	}

	async function showSent() {
		sentJson = (await claude.sent().catch(() => null)) ?? '';
	}

	onMount(() => {
		if (!claude.loaded) void claude.load();
	});
	const trashName = $derived(t.os.trash[os]);
	const space = $derived(explorer.drive?.space);
	const summary = $derived(
		summaryOf(
			items,
			suggestions.selection,
			space ? { available: space.availableBytes, trash: trashed, trashName } : undefined,
			s,
			language,
			recs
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

			{#if showClaude}
				<section class="group" aria-labelledby="group-claude" data-testid="suggestions-claude">
					<div class="group-head">
						<h2 class="group-name claude-name" id="group-claude">
							<span class="sparkles"><Icon icon={Sparkles} size="14" /></span>{dt.section}
						</h2>
						{#if claude.report && cards.some((c) => !c.blocked)}
							<span class="group-total bz-mono">{claudeTotal}</span>
						{/if}
					</div>

					{#if claude.running}
						<div class="card running" aria-busy="true" data-testid="claude-running">
							<span class="line" role="status" data-testid="claude-elapsed">
								{dt.analyzing(
									modelName(t, claude.running.model),
									formatElapsed(claude.running.secs * 1000)
								)}
							</span>
							<ProgressBar indeterminate label={dt.analyzingLabel} />
							<div class="running-foot">
								<span class="secondary small">{dt.analyzingHint}</span>
								<Button size="dense" onclick={() => void claude.cancel()}>{t.ai.cancel}</Button>
							</div>
						</div>
					{:else if claudeError}
						<div class="card error" role="alert" data-testid="claude-error">
							<Notice title={claudeError.title}>
								<span class="problem">
									<span>{claudeError.text}</span>
									{#if claudeError.command}<code class="command">{claudeError.command}</code>{/if}
									{#if claudeError.detail}
										<span class="detail bz-mono">{claudeError.detail}</span>
									{/if}
								</span>
								{#snippet extra()}
									<Button
										size="dense"
										onclick={claudeError.primary === 'settings' ? onopensettings : analyze}
									>
										{claudeError.primary === 'settings' ? t.ai.openSettings : t.ai.retry}
									</Button>
								{/snippet}
							</Notice>
						</div>
					{:else if !claude.report}
						<div class="card start" data-testid="claude-start">
							<p class="intro-text">{dt.intro}</p>
							<div>
								<Button
									size="dense"
									icon={Sparkles}
									disabled={aiBusy}
									onclick={analyze}
									data-testid="claude-analyze"
								>
									{dt.analyze}
								</Button>
							</div>
							{#if aiBusy}<span class="secondary small">{t.ai.busy}</span>{/if}
						</div>
					{/if}

					{#if claude.report}
						{@const report = claude.report}
						<div class="report" data-testid="claude-report">
							<p class="overview">{report.overview}</p>
							<span class="meta">
								<span>
									{dt.meta(modelLabel(report.model), aiAgo(t, Date.now() - report.createdAt))}
								</span>
								<span aria-hidden="true">·</span>
								<button type="button" class="link" onclick={() => void showSent()}>
									{t.ai.showSent}
								</button>
								{#if ai?.enabled && !claude.running}
									<span aria-hidden="true">·</span>
									<button
										type="button"
										class="link"
										disabled={aiBusy}
										onclick={analyze}
										data-testid="claude-again"
									>
										{dt.again}
									</button>
								{/if}
							</span>
						</div>
						{#if stale}
							<p class="note" data-testid="claude-stale"><Icon icon={Info} size="14" />{stale}</p>
						{/if}
						{#each cards as card (card.key)}
							<SuggestionCard
								data-claude={card.node}
								source="claude"
								title={card.title}
								safety={card.safety}
								badge={card.badge}
								path={card.path}
								pathText={card.pathText}
								verb={card.verb}
								explanation={card.reason}
								size={card.size}
								checked={card.checked}
								onchange={(checked) => suggestions.toggle(card.key, checked)}
								blocked={card.blocked}
								locked={card.locked}
							/>
						{/each}
						{#if cards.length === 0}
							<p class="secondary" data-testid="claude-none">{dt.none}</p>
						{/if}
						{#if dropped}<p class="small" data-testid="claude-dropped">{dropped}</p>{/if}
						<p class="small">{dt.opinion}</p>
					{/if}
				</section>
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
					extra={summary.claude > 0
						? dt.includes(summary.claude, formatCount(summary.claude, language))
						: undefined}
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

<Dialog
	open={sentJson !== null}
	title={dt.sentTitle}
	size="lg"
	initialFocus="[data-initial]"
	onclose={() => (sentJson = null)}
>
	<div class="sent" data-testid="claude-sent">
		<p class="secondary">{t.ai.sentHint}</p>
		<pre class="json bz-mono">{sentJson}</pre>
	</div>
	{#snippet actions()}
		<Button data-initial variant="secondary" onclick={() => (sentJson = null)}>{t.ai.close}</Button>
	{/snippet}
</Dialog>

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

	.claude-name {
		display: flex;
		align-items: center;
		gap: var(--bz-space-6);
	}

	.sparkles {
		display: inline-flex;
		color: var(--bz-accent);
	}

	.running,
	.start {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-12);
		padding: var(--bz-space-18);
	}

	.running .line {
		font-size: var(--bz-type-size-14);
		color: var(--bz-text-body);
	}

	.running-foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--bz-space-12);
	}

	.error {
		padding: var(--bz-space-18);
		border-color: var(--bz-accent-border);
		background: var(--bz-accent-surface);
	}

	.intro-text {
		max-width: var(--bz-suggest-list-min);
		margin: 0;
		font-size: var(--bz-type-size-14);
		line-height: var(--bz-type-line-height-normal);
		color: var(--bz-text-body);
	}

	.report {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-10);
		padding: var(--bz-space-2) 0 var(--bz-space-4);
	}

	.overview {
		margin: 0;
		font-size: var(--bz-type-size-14);
		line-height: var(--bz-type-line-height-normal);
		color: var(--bz-text-body);
	}

	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--bz-space-4) var(--bz-space-8);
		font-size: var(--bz-type-size-13);
		color: var(--bz-text-secondary);
	}

	.link {
		padding: 0;
		border: none;
		background: none;
		color: var(--bz-accent);
		font: inherit;
		font-weight: var(--bz-type-weight-medium);
		cursor: pointer;
	}

	.link:hover {
		color: var(--bz-accent-hover);
	}

	.link:disabled {
		color: var(--bz-text-disabled);
		cursor: not-allowed;
	}

	.note {
		display: flex;
		gap: var(--bz-space-8);
		margin: 0;
		padding: var(--bz-space-10) var(--bz-space-12);
		border-radius: var(--bz-radius-10);
		background: var(--bz-bg-code);
		font-size: var(--bz-type-size-13);
		line-height: var(--bz-type-line-height-snug);
		color: var(--bz-text-body);
	}

	.small {
		margin: 0;
		font-size: var(--bz-type-size-12);
		line-height: var(--bz-type-line-height-snug);
		color: var(--bz-text-secondary);
	}

	.problem {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--bz-space-6);
	}

	.command {
		padding: var(--bz-space-4) var(--bz-space-8);
		border-radius: var(--bz-radius-6);
		background: var(--bz-bg-code);
		font-family: var(--bz-type-family-mono);
		font-size: var(--bz-type-size-13);
		color: var(--bz-text-body);
	}

	.sent {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-14);
		min-height: 0;
	}

	.json {
		margin: 0;
		padding: var(--bz-space-14) var(--bz-space-16);
		border-radius: var(--bz-radius-10);
		background: var(--bz-bg-code);
		color: var(--bz-text-body);
		font-size: var(--bz-type-size-12);
		line-height: var(--bz-type-line-height-normal);
		overflow: auto;
		max-height: var(--bz-dialog-list-max);
		white-space: pre;
	}
</style>
