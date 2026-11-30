<script lang="ts">
	// Fonts are bundled with the app (RNF-6): no request ever leaves the app for them.
	import '@fontsource-variable/inter';
	import '@fontsource-variable/jetbrains-mono';
	import '#lib/design/tokens.css';
	import '#lib/design/global.css';
	import { onMount } from 'svelte';
	import { trackInputModality } from '#lib/focus/modality.ts';
	import { getBackend } from '#lib/ipc/index.ts';
	import { settingsDialog } from '#lib/settings/state.svelte.ts';
	import SettingsDialog from './SettingsDialog.svelte';

	let { children } = $props();

	// Pointer or keyboard, on <html>: after a click, the focus the app moves is not painted
	// (improve-dialog-close-and-focus, D7).
	onMount(() => trackInputModality(window, document.documentElement));

	// «Ajustes…» of the macOS app menu (and ⌘,) opens Settings over any screen (add-language-setting).
	onMount(() => {
		let stop: (() => void) | undefined;
		let gone = false;
		void getBackend()
			.then((backend) => backend.onOpenSettings(() => settingsDialog.show()))
			.then((unlisten) => {
				if (gone) unlisten();
				else stop = unlisten;
			});
		return () => {
			gone = true;
			stop?.();
		};
	});
</script>

{@render children()}
<SettingsDialog />
