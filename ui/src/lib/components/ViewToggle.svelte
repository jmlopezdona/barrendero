<!--
  View selector (add-treemap-view, D9): a segmented control of exclusive options, each with an
  icon and a text, announced as a radio group (WAI-ARIA «radio group»). A single Tab stop on the
  chosen option; ←/→ (and ↑/↓) choose the previous or next one and move the focus with it, Inicio
  and Fin the first and the last. Choosing is immediate: changing the view has no cost. It keeps
  nothing: the screen gives the value and is told about each choice.
-->
<script lang="ts" generics="T extends string">
	import type { Component } from 'svelte';
	import Icon from './Icon.svelte';

	type Option = {
		value: T;
		label: string;
		icon: Component<{ size?: number; strokeWidth?: number; class?: string }>;
	};

	type Props = {
		/** Accessible name of the group, e.g. «Vista del mapa». */
		label: string;
		options: Option[];
		value: T;
		onchange?: (value: T) => void;
		'data-testid'?: string;
	};

	let { label, options, value, onchange, 'data-testid': testid }: Props = $props();

	let group = $state<HTMLDivElement>();

	function choose(index: number, focus: boolean) {
		const option = options[index];
		if (!option) return;
		if (option.value !== value) onchange?.(option.value);
		if (focus) group?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[index]?.focus();
	}

	function onkeydown(event: KeyboardEvent, index: number) {
		const last = options.length - 1;
		const next =
			event.key === 'ArrowRight' || event.key === 'ArrowDown'
				? index === last
					? 0
					: index + 1
				: event.key === 'ArrowLeft' || event.key === 'ArrowUp'
					? index === 0
						? last
						: index - 1
					: event.key === 'Home'
						? 0
						: event.key === 'End'
							? last
							: undefined;
		if (next === undefined) return;
		event.preventDefault();
		choose(next, true);
	}
</script>

<div class="toggle" role="radiogroup" aria-label={label} bind:this={group} data-testid={testid}>
	{#each options as option, index (option.value)}
		{@const checked = option.value === value}
		<button
			type="button"
			role="radio"
			class="option"
			aria-checked={checked}
			tabindex={checked ? 0 : -1}
			data-value={option.value}
			onclick={() => choose(index, false)}
			onkeydown={(event) => onkeydown(event, index)}
		>
			<Icon icon={option.icon} size="14" />
			<span>{option.label}</span>
		</button>
	{/each}
</div>

<style>
	.toggle {
		display: inline-flex;
		flex: none;
		align-self: flex-start;
		gap: var(--bz-space-2);
		padding: var(--bz-space-3);
		border: var(--bz-stroke-1) solid var(--bz-border-default);
		border-radius: var(--bz-radius-10);
		background: var(--bz-bg-sunken);
	}

	.option {
		display: inline-flex;
		align-items: center;
		gap: var(--bz-space-6);
		height: var(--bz-target-dense);
		padding: 0 var(--bz-space-12);
		border: none;
		border-radius: var(--bz-radius-8);
		background: transparent;
		color: var(--bz-text-secondary);
		font: var(--bz-type-weight-medium) var(--bz-type-size-13) / 1 var(--bz-type-family-sans);
		cursor: pointer;
	}

	.option:hover {
		background: var(--bz-bg-row-hover);
	}

	.option[aria-checked='true'] {
		background: var(--bz-bg-raised);
		color: var(--bz-text-primary);
		font-weight: var(--bz-type-weight-semibold);
	}

	.option:focus-visible {
		outline: var(--bz-stroke-2) solid var(--bz-focus-ring);
		outline-offset: calc(var(--bz-stroke-2) * -1);
	}
</style>
