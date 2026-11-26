<!--
  App logo glyph: a magic (witch's) broom with two sparkles. Lucide has no broom that reads as
  Barrendero's, so this one is drawn on Lucide's 24 × 24 grid and rendered by Lucide's own
  `Icon`, which keeps the same props, stroke and accessibility handling as `@lucide/svelte/icons/*`.
  Use it through `#lib/components/Icon.svelte` like any other icon.
-->
<script module lang="ts">
	import type { IconNode } from '@lucide/svelte';

	export const magicBroomNode: IconNode = [
		// Handle.
		['path', { d: 'M21.5 2.5 13.5 10.5' }],
		// Binding where the bristles meet the handle.
		['path', { d: 'M11.5 9 15 12.5' }],
		// Flared bristles.
		['path', { d: 'M11.5 9C9 9 5 12 2.5 15.5c2 1 4.5 3.5 6 6C12 19 15 15 15 12.5' }],
		['path', { d: 'm8.5 13.5-1.8 2.4' }],
		['path', { d: 'm11 15-1.6 3.2' }],
		// Four-pointed star, clear of the bristles.
		['path', { d: 'M4.5 1.5 5.4 3.6 7.5 4.5 5.4 5.4 4.5 7.5 3.6 5.4 1.5 4.5 3.6 3.6z' }],
		// Small sparkle.
		['path', { d: 'M19 15.5v3' }],
		['path', { d: 'M17.5 17h3' }]
	];
</script>

<script lang="ts">
	import { Icon as LucideIcon } from '@lucide/svelte';

	let {
		size,
		strokeWidth,
		class: className
	}: { size?: number; strokeWidth?: number; class?: string } = $props();
</script>

<LucideIcon iconNode={magicBroomNode} {size} {strokeWidth} class={className} />
