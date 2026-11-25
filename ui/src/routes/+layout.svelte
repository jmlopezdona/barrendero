<script lang="ts">
	// Fonts are bundled with the app (RNF-6): no request ever leaves the app for them.
	import '@fontsource-variable/inter';
	import '@fontsource-variable/jetbrains-mono';
	import '#lib/design/tokens.css';
	import '#lib/design/global.css';

	let { children } = $props();
</script>

{@render children()}
