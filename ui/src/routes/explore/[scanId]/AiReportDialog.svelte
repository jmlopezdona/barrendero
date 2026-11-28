<!--
  «¿Qué es esto?» (add-ai-folder-explain, D10; 08.1-preguntando.png … 08.6-no-instalado.png): asks
  the user's Claude Code about a folder, or opens its saved report at once. Four views: asking
  (with «Cancelar», also Esc), the report (with «Ver lo que se envió» and «Volver a preguntar»),
  what was sent, and an error with how to solve it. It never marks or deletes anything (RF-AI-3):
  a recommendation only takes the Explorer to its folder.
-->
<script lang="ts">
	import CircleHelp from '@lucide/svelte/icons/circle-help';
	import Info from '@lucide/svelte/icons/info';
	import {
		AiRecommendation,
		Button,
		Dialog,
		Icon,
		Notice,
		ProgressBar
	} from '#lib/components/index.ts';
	import {
		errorView,
		metaLine,
		modelName,
		recommendationItems,
		staleText,
		type ErrorView
	} from '#lib/ai/report.ts';
	import { formatElapsed } from '#lib/format/number.ts';
	import { i18n } from '#lib/i18n/index.svelte.ts';
	import type { AiError, AiModel, Backend, FolderReportView, NodeId } from '#lib/ipc/types.ts';

	type Target = { id: NodeId; name: string; path: string; sizeText: string };

	type Props = {
		backend: Backend | undefined;
		scanId: number;
		/** The folder asked about; `null` closes the dialog. */
		target: Target | null;
		/** The model chosen in Settings, for «Preguntando a Claude (Opus)…». */
		model: AiModel;
		windows: boolean;
		onclose: () => void;
		/** Takes the Explorer to a recommended folder (the user marks it if they want). */
		ongo: (node: NodeId) => void;
		/** A report was saved: the selection card may offer it now. */
		onsaved: () => void;
		onopensettings: () => void;
	};

	let { backend, scanId, target, model, windows, onclose, ongo, onsaved, onopensettings }: Props =
		$props();

	const t = $derived(i18n.t);
	const language = $derived(i18n.language);

	type View =
		| { kind: 'loading' }
		| { kind: 'asking'; model: AiModel; secs: number }
		| { kind: 'report'; report: FolderReportView }
		| { kind: 'sent'; report: FolderReportView; json: string }
		| { kind: 'error'; error: ErrorView };

	let view = $state<View>({ kind: 'loading' });
	/** Only the answer for the folder open now counts. */
	let request = 0;

	$effect(() => {
		if (target && backend) void openFor(target, backend);
	});

	async function openFor(folder: Target, api: Backend) {
		const mine = ++request;
		view = { kind: 'loading' };
		const saved = await api.getAiReport(scanId, folder.id).catch(() => null);
		if (mine !== request) return;
		if (saved) view = { kind: 'report', report: saved };
		else void ask(folder, api);
	}

	async function ask(folder: Target, api: Backend) {
		const mine = ++request;
		view = { kind: 'asking', model, secs: 0 };
		try {
			const report = await api.explainFolder(scanId, folder.id, (progress) => {
				if (mine !== request || view.kind !== 'asking') return;
				view =
					progress.kind === 'started'
						? { kind: 'asking', model: progress.model, secs: 0 }
						: { ...view, secs: progress.secs };
			});
			if (mine !== request) return;
			view = { kind: 'report', report };
			onsaved();
		} catch (error) {
			if (mine !== request) return;
			const code = (error as Partial<AiError> | null)?.code;
			if (code === 'cancelled') {
				onclose();
				return;
			}
			view = {
				kind: 'error',
				error: errorView(
					t,
					(code ? error : { code: 'serviceError', detail: String(error) }) as AiError,
					windows
				)
			};
		}
	}

	async function showSent(report: FolderReportView) {
		if (!target || !backend) return;
		const json = (await backend.getAiReportDigest(scanId, target.id).catch(() => null)) ?? '';
		view = { kind: 'sent', report, json };
	}

	function close() {
		if (view.kind === 'asking') {
			// Esc or «Cancelar» while asking: the query stops and nothing is saved.
			void backend?.cancelAi();
			return;
		}
		request += 1;
		onclose();
	}

	function again() {
		if (target && backend) void ask(target, backend);
	}

	const report = $derived(view.kind === 'report' ? view.report : null);
	const items = $derived(report ? recommendationItems(t, report, language) : []);
	const stale = $derived(report ? staleText(t, report, language) : null);
	const otherLanguage = $derived(
		report && report.language !== language
			? t.ai.otherLanguage(t.settings.languageInText[report.language])
			: null
	);
</script>

<Dialog
	open={target !== null}
	title={target ? t.ai.title(target.name) : ''}
	description={target ? `${target.path} · ${target.sizeText}` : undefined}
	icon={CircleHelp}
	iconTone="accent"
	size="lg"
	initialFocus="[data-initial]"
	contentKey={view.kind}
	onclose={close}
>
	{#if view.kind === 'asking'}
		<div class="asking" data-testid="ai-asking">
			<ProgressBar indeterminate label={t.ai.askingLabel} />
			<span class="line" aria-live="polite">
				{t.ai.asking(modelName(t, view.model), formatElapsed(view.secs * 1000))}
			</span>
			<p class="secondary">{t.ai.askingHint}</p>
		</div>
	{:else if view.kind === 'report'}
		{@const shown = view.report}
		<div class="report" data-testid="ai-report">
			<span class="meta">{metaLine(t, shown, Date.now(), language)}</span>
			{#if stale}
				<p class="note" data-testid="ai-stale"><Icon icon={Info} size="14" />{stale}</p>
			{/if}
			{#if otherLanguage}
				<p class="note" data-testid="ai-other-language">
					<Icon icon={Info} size="14" />{otherLanguage}
				</p>
			{/if}
			<p class="summary">{shown.summary}</p>
			<h3 class="overline">{t.ai.recommendations}</h3>
			{#if items.length > 0}
				<ul class="list">
					{#each items as item (item.node)}
						<AiRecommendation
							path={item.path}
							pathText={item.pathText}
							sizeText={item.sizeText}
							actionLabel={item.actionLabel}
							safety={item.safety}
							safetyLabel={item.safetyLabel}
							protectedLabel={item.protectedLabel}
							reason={item.reason}
							goToLabel={t.ai.goTo}
							ongo={() => ongo(item.node)}
						/>
					{/each}
				</ul>
			{:else}
				<p class="secondary">{t.ai.none}</p>
			{/if}
			{#if shown.dropped > 0}
				<p class="small">{t.ai.dropped(shown.dropped)}</p>
			{/if}
			<p class="small">{t.ai.opinion}</p>
		</div>
	{:else if view.kind === 'sent'}
		<div class="sent" data-testid="ai-sent">
			<p class="secondary">{t.ai.sentHint}</p>
			<pre class="json bz-mono">{view.json}</pre>
		</div>
	{:else if view.kind === 'error'}
		<div role="alert" data-testid="ai-error">
			<Notice title={view.error.title}>
				<span class="problem">
					<span>{view.error.text}</span>
					{#if view.error.command}<code class="command">{view.error.command}</code>{/if}
					{#if view.error.detail}<span class="detail bz-mono">{view.error.detail}</span>{/if}
				</span>
			</Notice>
		</div>
	{/if}
	{#snippet actions()}
		{#if view.kind === 'asking'}
			<Button data-initial onclick={close}>{t.ai.cancel}</Button>
		{:else if view.kind === 'report'}
			{@const shown = view.report}
			<span class="left">
				<Button variant="ghost" tone="accent" onclick={() => void showSent(shown)}>
					{t.ai.showSent}
				</Button>
			</span>
			<Button variant="secondary" onclick={again}>{t.ai.askAgain}</Button>
			<Button data-initial variant="primary" onclick={close}>{t.ai.close}</Button>
		{:else if view.kind === 'sent'}
			{@const shown = view.report}
			<Button
				data-initial
				variant="secondary"
				onclick={() => (view = { kind: 'report', report: shown })}
			>
				{t.ai.backToReport}
			</Button>
		{:else if view.kind === 'error'}
			<Button variant="secondary" onclick={close}>{t.ai.close}</Button>
			{#if view.error.primary === 'settings'}
				<Button
					data-initial
					variant="primary"
					onclick={() => {
						close();
						onopensettings();
					}}
				>
					{t.ai.openSettings}
				</Button>
			{:else}
				<Button data-initial variant="primary" onclick={again}>{t.ai.retry}</Button>
			{/if}
		{/if}
	{/snippet}
</Dialog>

<style>
	.asking,
	.report,
	.sent {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-14);
		min-height: 0;
	}

	/* The report scrolls inside, so that its buttons stay in view below it. */
	.report {
		overflow-y: auto;
		margin: 0 calc(var(--bz-space-6) * -1);
		padding: 0 var(--bz-space-6);
	}

	.line {
		font-size: var(--bz-type-size-14);
		color: var(--bz-text-body);
	}

	.secondary {
		margin: 0;
		font-size: var(--bz-type-size-14);
		line-height: var(--bz-type-line-height-snug);
		color: var(--bz-text-secondary);
	}

	.meta,
	.small {
		margin: 0;
		font-size: var(--bz-type-size-12);
		line-height: var(--bz-type-line-height-snug);
		color: var(--bz-text-secondary);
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

	.summary {
		margin: 0;
		font-size: var(--bz-type-size-14);
		line-height: var(--bz-type-line-height-normal);
		color: var(--bz-text-body);
	}

	.overline {
		margin: var(--bz-space-4) 0 0;
		font-size: var(--bz-type-size-13);
		font-weight: var(--bz-type-weight-semibold);
		letter-spacing: var(--bz-type-tracking-wide);
		text-transform: uppercase;
		color: var(--bz-text-secondary);
	}

	.list {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-8);
		margin: 0;
		padding: 0;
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

	.detail {
		font-size: var(--bz-type-size-12);
		color: var(--bz-text-secondary);
	}

	.left {
		margin-right: auto;
	}
</style>
