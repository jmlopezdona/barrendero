<!--
  Settings (add-language-setting, D1, D2 and D6): a dialog over any screen, mounted once in the
  layout. «General» › «Idioma» applies the language as soon as it is chosen, without a save
  button; if the choice cannot be saved it is applied for this session and a warning says which
  language Barrendero will open in next time (06-ajustes-macos.png … 06.4-foco.png).
  add-light-theme (D6): «Apariencia» under «Idioma», both groups in a row (decision of the user,
  07.9-ajustes.png), and one warning for both settings: the last choice that could not be saved.
  add-ai-folder-explain (D9): 720 px wide (decision of the user) and the «Inteligencia Artificial»
  section: «Usar Claude», the status of the user's Claude Code (no token: Barrendero runs the
  user's Claude Code) and the model (06.5-ia-desactivada.png … 06.7-ia-no-encontrado.png).
-->
<script lang="ts">
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import { Button, Checkbox, Dialog, Icon, Notice, RadioGroup } from '#lib/components/index.ts';
	import { modelOptions, statusView } from '#lib/ai/settings.ts';
	import { theme } from '#lib/design/theme.svelte.ts';
	import { i18n, setLanguage } from '#lib/i18n/index.svelte.ts';
	import { getBackend } from '#lib/ipc/index.ts';
	import type {
		AiModel,
		AiSettings,
		AiStatus,
		AppearanceChoice,
		LanguageChoice
	} from '#lib/ipc/types.ts';
	import {
		appearanceOptions,
		osOf,
		saveNotice,
		type LastFailure
	} from '#lib/settings/appearance.ts';
	import {
		activeLanguage,
		languageOptions,
		notSaved,
		openedModel,
		saved,
		saveFailureDetail,
		type LanguageModel
	} from '#lib/settings/language.ts';
	import { settingsDialog } from '#lib/settings/state.svelte.ts';

	const t = $derived(i18n.t);

	let model = $state<LanguageModel | null>(null);
	let os = $state<'macos' | 'windows'>('macos');
	/** The OS's message if the last appearance could not be saved. */
	let appearanceFailure = $state<string | null>(null);
	/** Which setting failed last: the warning speaks of that one. */
	let last = $state<LastFailure>(null);
	/** The AI settings, and the status of Claude Code (`null` while it is checked). */
	let ai = $state<AiSettings | null>(null);
	let aiStatus = $state<AiStatus | null>(null);
	let aiFailure = $state<string | null>(null);
	const status = $derived(statusView(t, aiStatus, os === 'windows'));
	const notice = $derived(saveNotice(t, model, appearanceFailure, last, aiFailure));
	/** Only the answer to the last choice counts, if several are made quickly. */
	let chosen = 0;

	$effect(() => {
		if (settingsDialog.open) void load();
	});

	async function load() {
		const backend = await getBackend();
		const [setting, info, aiSetting] = await Promise.all([
			backend.getLanguageSetting(),
			backend.appInfo(),
			backend.getAiSettings()
		]);
		model = openedModel(setting, model);
		os = osOf(info);
		ai = aiSetting;
		if (ai.enabled) void checkClaude(false);
	}

	/** The status of Claude Code, without using the subscription; `refresh` looks for it again. */
	async function checkClaude(refresh: boolean) {
		aiStatus = null;
		const backend = await getBackend();
		try {
			aiStatus = await backend.getAiStatus(refresh);
		} catch {
			// Off in the meantime: nothing to show.
			aiStatus = null;
		}
	}

	async function chooseAi(next: AiSettings) {
		const turnedOn = next.enabled && !ai?.enabled;
		ai = next;
		const request = ++chosen;
		const backend = await getBackend();
		try {
			await backend.setAiEnabled(next.enabled);
			await backend.setAiModel(next.model);
			if (request !== chosen) return;
			allSaved();
		} catch (error) {
			if (request !== chosen) return;
			aiFailure = saveFailureDetail(error);
			last = 'ai';
		}
		if (turnedOn) void checkClaude(false);
	}

	/** The backend saves every setting each time: a saved change saves the other one too. */
	function allSaved() {
		if (model) model = saved(model, model.choice);
		appearanceFailure = null;
		aiFailure = null;
		last = null;
	}

	async function choose(choice: LanguageChoice) {
		if (!model) return;
		const request = ++chosen;
		const backend = await getBackend();
		try {
			const active = await backend.setLanguageChoice(choice);
			if (request !== chosen || !model) return;
			model = saved(model, choice);
			allSaved();
			setLanguage(active);
		} catch (error) {
			if (request !== chosen || !model) return;
			model = notSaved(model, choice, saveFailureDetail(error));
			last = 'language';
			setLanguage(activeLanguage(model));
		}
	}

	async function chooseAppearance(choice: AppearanceChoice) {
		// Applied at once, before the backend answers (it only sets the window's native theme).
		theme.setChoice(choice);
		const request = ++chosen;
		const backend = await getBackend();
		try {
			await backend.setAppearanceChoice(choice);
			if (request !== chosen) return;
			allSaved();
		} catch (error) {
			if (request !== chosen) return;
			appearanceFailure = saveFailureDetail(error);
			last = 'appearance';
		}
	}
</script>

<Dialog
	open={settingsDialog.open}
	contentKey={model !== null}
	title={t.settings.title}
	closeLabel={t.common.close}
	size="lg"
	onclose={() => settingsDialog.close()}
>
	<section class="section" aria-labelledby="settings-general">
		<h3 id="settings-general" class="overline">{t.settings.general}</h3>
		{#if model}
			<div class="setting">
				<div class="heading" aria-hidden="true">
					<span class="label">{t.settings.language}</span>
				</div>
				<p class="hint" id="settings-language-hint">{t.settings.languageHint}</p>
				<RadioGroup
					legend={t.settings.language}
					name="settings-language"
					orientation="horizontal"
					value={model.choice}
					options={languageOptions(t, model.system)}
					onchange={(choice) => void choose(choice)}
				/>
			</div>
			<div class="setting">
				<div class="heading" aria-hidden="true">
					<span class="label">{t.settings.appearance}</span>
				</div>
				<p class="hint">{t.settings.appearanceHint(t.os.name[os])}</p>
				<RadioGroup
					legend={t.settings.appearance}
					name="settings-appearance"
					orientation="horizontal"
					value={theme.choice}
					options={appearanceOptions(t)}
					onchange={(choice) => void chooseAppearance(choice)}
				/>
			</div>
			{#if notice}
				<div role="alert" data-testid="settings-save-failed">
					<Notice title={t.settings.saveFailedTitle}>
						<span class="failure">
							<span>{notice.text}</span>
							<span class="detail">{notice.detail}</span>
						</span>
					</Notice>
				</div>
			{/if}
		{/if}
	</section>
	{#if ai}
		{@const current = ai}
		<section class="section" aria-labelledby="settings-ai" data-testid="settings-ai">
			<h3 id="settings-ai" class="overline">{t.ai.section}</h3>
			<div class="setting">
				<span class="use">
					<Checkbox
						label={t.ai.use}
						checked={current.enabled}
						aria-describedby="settings-ai-hint"
						onchange={(event) =>
							void chooseAi({ ...current, enabled: event.currentTarget.checked })}
					/>
				</span>
				<p class="hint indent" id="settings-ai-hint">{t.ai.useHint}</p>
			</div>
			{#if current.enabled}
				<div class="indent ai-details">
					{#if status.kind === 'problem'}
						<div role="status" data-testid="settings-ai-status">
							<Notice title={status.title}>
								<span class="problem">
									<span>{status.text}</span>
									{#if status.command}<code class="command">{status.command}</code>{/if}
									<span>
										<Button variant="secondary" size="dense" onclick={() => void checkClaude(true)}>
											{t.ai.checkAgain}
										</Button>
									</span>
								</span>
							</Notice>
						</div>
					{:else}
						<p
							class="status"
							role="status"
							data-testid="settings-ai-status"
							data-kind={status.kind}
						>
							{#if status.kind === 'ready'}<span class="ok">
									<Icon icon={CircleCheck} size="14" />
								</span>{/if}
							<span>{status.text}</span>
						</p>
					{/if}
					<div class="setting">
						<div class="heading" aria-hidden="true">
							<span class="label">{t.ai.model}</span>
						</div>
						<p class="hint">{t.ai.modelHint}</p>
						<RadioGroup
							legend={t.ai.model}
							name="settings-ai-model"
							orientation="horizontal"
							value={current.model}
							options={modelOptions(t)}
							onchange={(model: AiModel) => void chooseAi({ ...current, model })}
						/>
					</div>
				</div>
			{/if}
		</section>
	{/if}
	{#snippet actions()}
		<Button variant="primary" onclick={() => settingsDialog.close()}>{t.common.close}</Button>
	{/snippet}
</Dialog>

<style>
	.section {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-14);
	}

	.overline {
		margin: 0;
		font-size: var(--bz-type-size-13);
		font-weight: var(--bz-type-weight-semibold);
		letter-spacing: var(--bz-type-tracking-wide);
		text-transform: uppercase;
		color: var(--bz-text-secondary);
	}

	.setting {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-4);
	}

	.label {
		font-size: var(--bz-type-size-15);
		font-weight: var(--bz-type-weight-semibold);
		color: var(--bz-text-primary);
	}

	.hint {
		margin: 0 0 var(--bz-space-6);
		font-size: var(--bz-type-size-13);
		line-height: var(--bz-type-line-height-snug);
		color: var(--bz-text-secondary);
	}

	.failure {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-4);
	}

	.detail {
		font-family: var(--bz-type-family-mono);
	}

	.use {
		font-size: var(--bz-type-size-15);
		font-weight: var(--bz-type-weight-semibold);
	}

	.indent {
		padding-left: calc(var(--bz-control-check) + var(--bz-space-8));
	}

	.ai-details {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-14);
	}

	.status {
		display: flex;
		align-items: center;
		gap: var(--bz-space-8);
		margin: 0;
		font-size: var(--bz-type-size-14);
		color: var(--bz-text-body);
	}

	.ok {
		display: inline-flex;
		color: var(--bz-success-text);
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
</style>
