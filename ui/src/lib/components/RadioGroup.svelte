<!--
  Group of exclusive options (add-base-components, D3): a fieldset with native radios, so the
  arrow keys move the selection; drawn with `appearance: none` and tokens, like Checkbox. An option with `variant: 'danger'` is drawn with `danger`
  (e.g. «Eliminar definitivamente»).

  The legend floats, so that it is laid out as a plain block: the macOS webview (WebKit) counted
  the height of a fieldset's legend twice on the first layout of a modal dialog and fixed it on
  the next one, so the dialog shrank 27 px under the first click and the click on «Mover a la
  Papelera» was lost (add-empty-trash). The options are laid out by an inner box.
-->
<script lang="ts" generics="T extends string">
	type Option = {
		value: T;
		label: string;
		description?: string;
		variant?: 'default' | 'danger';
		disabled?: boolean;
		/**
		 * Language of the label if it differs from the page's, so screen readers pronounce it right
		 * («English» in a Spanish interface, add-language-setting).
		 */
		lang?: string;
	};

	type Props = {
		/** Accessible name of the group, e.g. «Modo de borrado». */
		legend: string;
		/** Show the legend; hidden by default (still read by screen readers). */
		showLegend?: boolean;
		name: string;
		options: Option[];
		value?: T;
		orientation?: 'horizontal' | 'vertical';
		/** `card`: each option is a bordered box, as in the deletion dialog (03.3-confirmar.png). */
		appearance?: 'plain' | 'card';
		disabled?: boolean;
		onchange?: (value: T) => void;
	};

	let {
		legend,
		showLegend = false,
		name,
		options,
		value = $bindable(),
		orientation = 'horizontal',
		appearance = 'plain',
		disabled = false,
		onchange
	}: Props = $props();
</script>

<fieldset class="group" data-appearance={appearance} {disabled}>
	<legend class:visually-hidden={!showLegend}>{legend}</legend>
	<div class="options" data-orientation={appearance === 'card' ? 'vertical' : orientation}>
		{#each options as option (option.value)}
			<label
				class="option"
				class:disabled={disabled || option.disabled}
				data-variant={option.variant ?? 'default'}
			>
				<input
					type="radio"
					{name}
					value={option.value}
					bind:group={value}
					disabled={option.disabled}
					onchange={() => onchange?.(option.value)}
				/>
				<span class="text">
					<span lang={option.lang}>{option.label}</span>
					{#if option.description}<span class="description">{option.description}</span>{/if}
				</span>
			</label>
		{/each}
	</div>
</fieldset>

<style>
	.group {
		margin: 0;
		padding: 0;
		border: none;
		min-width: 0;
	}

	.options {
		clear: both;
		display: flex;
		flex-wrap: wrap;
		gap: var(--bz-space-8) var(--bz-space-18);
	}

	.options[data-orientation='vertical'] {
		flex-direction: column;
	}

	legend {
		float: left;
		width: 100%;
		padding: 0;
		margin-bottom: var(--bz-space-8);
		font-size: var(--bz-type-size-13);
		color: var(--bz-text-secondary);
	}

	.visually-hidden {
		position: absolute;
		width: var(--bz-stroke-1);
		height: var(--bz-stroke-1);
		margin: 0;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	.option {
		display: inline-flex;
		align-items: center;
		gap: var(--bz-space-8);
		min-height: var(--bz-target-dense);
		color: var(--bz-text-primary);
		font-size: var(--bz-type-size-14);
		cursor: pointer;
	}

	.option.disabled {
		color: var(--bz-text-disabled);
		cursor: not-allowed;
	}

	.text {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-2);
	}

	.description {
		font-size: var(--bz-type-size-13);
		color: var(--bz-text-secondary);
	}

	input {
		--mark: var(--bz-accent);
		flex: none;
		width: var(--bz-control-check);
		height: var(--bz-control-check);
		margin: 0;
		appearance: none;
		border: var(--bz-stroke-1) solid var(--bz-border-hover);
		border-radius: var(--bz-radius-full);
		background: var(--bz-bg-raised);
		cursor: inherit;
		transition-property: background-color, border-color;
		transition-duration: var(--bz-motion-fast-duration);
	}

	.option[data-variant='danger'] input {
		--mark: var(--bz-danger);
	}

	/* Checked: a ring and a centred dot in the mark colour. */
	input:checked {
		border: var(--bz-stroke-2) solid var(--mark);
		background: radial-gradient(circle, var(--mark) 0 40%, transparent 45%);
	}

	input:disabled {
		border-color: var(--bz-border);
		background: var(--bz-bg-surface);
	}

	/* Card appearance: the checked option takes the accent (or danger) border. */
	[data-appearance='card'] .option {
		align-items: flex-start;
		gap: var(--bz-space-10);
		padding: var(--bz-space-12) var(--bz-space-14);
		border-radius: var(--bz-radius-10);
		border: var(--bz-stroke-1) solid var(--bz-border-strong);
		transition: border-color var(--bz-motion-fast-duration);
	}

	[data-appearance='card'] .option input {
		margin-top: var(--bz-stroke-1);
	}

	[data-appearance='card'] .option:has(input:checked) {
		border-color: var(--bz-accent);
	}

	[data-appearance='card'] .option[data-variant='danger']:has(input:checked) {
		border-color: var(--bz-danger);
	}

	[data-appearance='card'] .option > .text > :first-child {
		font-weight: var(--bz-type-weight-semibold);
	}
</style>
