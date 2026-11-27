<!--
  Settings (add-language-setting, D1, D2 and D6): a dialog over any screen, mounted once in the
  layout. «General» › «Idioma» applies the language as soon as it is chosen, without a save
  button; if the choice cannot be saved it is applied for this session and a warning says which
  language Barrendero will open in next time (06-ajustes-macos.png … 06.4-foco.png).
-->
<script lang="ts">
	import { Button, Dialog, Notice, RadioGroup } from '#lib/components/index.ts';
	import { i18n, setLanguage } from '#lib/i18n/index.svelte.ts';
	import { getBackend } from '#lib/ipc/index.ts';
	import type { LanguageChoice } from '#lib/ipc/types.ts';
	import {
		activeLanguage,
		failureText,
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
	/** Only the answer to the last choice counts, if several are made quickly. */
	let chosen = 0;

	$effect(() => {
		if (settingsDialog.open) void load();
	});

	async function load() {
		const setting = await (await getBackend()).getLanguageSetting();
		model = openedModel(setting, model);
	}

	async function choose(choice: LanguageChoice) {
		if (!model) return;
		const request = ++chosen;
		const backend = await getBackend();
		try {
			const active = await backend.setLanguageChoice(choice);
			if (request !== chosen || !model) return;
			model = saved(model, choice);
			setLanguage(active);
		} catch (error) {
			if (request !== chosen || !model) return;
			model = notSaved(model, choice, saveFailureDetail(error));
			setLanguage(activeLanguage(model));
		}
	}
</script>

<Dialog
	open={settingsDialog.open}
	contentKey={model !== null}
	title={t.settings.title}
	size="sm"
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
					orientation="vertical"
					value={model.choice}
					options={languageOptions(t, model.system)}
					onchange={(choice) => void choose(choice)}
				/>
			</div>
			{#if model.failure}
				<div role="alert" data-testid="settings-save-failed">
					<Notice title={t.settings.saveFailedTitle}>
						<span class="failure">
							<span>{failureText(t, model)}</span>
							<span class="detail">{model.failure}</span>
						</span>
					</Notice>
				</div>
			{/if}
		{/if}
	</section>
	{#snippet actions()}
		<Button variant="secondary" onclick={() => settingsDialog.close()}>{t.common.close}</Button>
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
</style>
