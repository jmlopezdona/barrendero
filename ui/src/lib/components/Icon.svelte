<!--
  Interface icon (add-base-components, D6): a Lucide icon with a token size and a 2 px stroke.
  Decorative by default (aria-hidden); pass `label` only when the icon carries meaning alone.
-->
<script lang="ts">
	import type { Component } from 'svelte';
	import { tokens } from '#lib/design/tokens.ts';

	type Props = {
		/** A Lucide icon component, e.g. `import X from '@lucide/svelte/icons/x'`. */
		icon: Component<{ size?: number; strokeWidth?: number; class?: string }>;
		size?: keyof typeof tokens.icon;
		/** Accessible name; without it the icon is hidden from screen readers. */
		label?: string;
		class?: string;
	};

	let { icon: Glyph, size = '14', label, class: className }: Props = $props();
</script>

{#if label}
	<span class="bz-icon" role="img" aria-label={label}>
		<Glyph size={tokens.icon[size]} strokeWidth={tokens.stroke['2']} class={className} />
	</span>
{:else}
	<span class="bz-icon" aria-hidden="true">
		<Glyph size={tokens.icon[size]} strokeWidth={tokens.stroke['2']} class={className} />
	</span>
{/if}

<style>
	.bz-icon {
		display: inline-flex;
		flex: none;
		line-height: 0;
	}
</style>
