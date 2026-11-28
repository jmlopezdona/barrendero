<!--
  Settings (add-language-setting, D1, D2 and D6): a dialog over any screen, mounted once in the
  layout. «General» › «Idioma» applies the language as soon as it is chosen, without a save
  button; if the choice cannot be saved it is applied for this session and a warning says which
  language Barrendero will open in next time (06-ajustes-macos.png … 06.4-foco.png).
  add-light-theme (D6): «Apariencia» under «Idioma», both groups in a row (decision of the user,
  07.9-ajustes.png), and one warning for both settings: the last choice that could not be saved.
-->
<script lang="ts">
	import { Button, Dialog, Notice, RadioGroup } from '#lib/components/index.ts';
	import { theme } from '#lib/design/theme.svelte.ts';
	import { i18n, setLanguage } from '#lib/i18n/index.svelte.ts';
	import { getBackend } from '#lib/ipc/index.ts';
	import type { AppearanceChoice, LanguageChoice } from '#lib/ipc/types.ts';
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
	const notice = $derived(saveNotice(t, model, appearanceFailure, last));
	/** Only the answer to the last choice counts, if several are made quickly. */
	let chosen = 0;

	$effect(() => {
		if (settingsDialog.open) void load();
	});

	async function load() {
		const backend = await getBackend();
		const [setting, info] = await Promise.all([backend.getLanguageSetting(), backend.appInfo()]);
		model = openedModel(setting, model);
		os = osOf(info);
	}

	/** The backend saves every setting each time: a saved change saves the other one too. */
	function allSaved() {
		if (model) model = saved(model, model.choice);
		appearanceFailure = null;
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
