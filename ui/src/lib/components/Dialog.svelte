<!--
  Modal dialog (add-base-components, D5) on a native <dialog> opened with showModal(): the rest
  of the page is inert and Esc fires `cancel`. On top of that, Tab cycles inside the dialog, the
  focus goes back to the element that opened it, and clicking the scrim does NOT close it, so a
  deletion confirmation is never lost by accident.
-->
<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import Icon from './Icon.svelte';

	type Props = {
		open?: boolean;
		title: string;
		/** Short text under the title. */
		description?: string;
		/** Icon in a danger box next to the title (e.g. empty the Trash). */
		icon?: Component<{ size?: number; strokeWidth?: number; class?: string }>;
		size?: 'sm' | 'md';
		/** CSS selector, inside the dialog, of the element that gets the focus when it opens. */
		initialFocus?: string;
		/** Called when the dialog asks to close (Esc). The owner sets `open` to false. */
		onclose?: () => void;
		children?: Snippet;
		actions?: Snippet;
	};

	let {
		open = $bindable(false),
		title,
		description,
		icon,
		size = 'md',
		initialFocus,
		onclose,
		children,
		actions
	}: Props = $props();

	const id = $props.id();
	let dialog: HTMLDialogElement | undefined = $state();
	let opener: HTMLElement | null = null;

	const FOCUSABLE =
		'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

	function focusables(): HTMLElement[] {
		if (!dialog) return [];
		return [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
			// Radios of a group: only the checked one (or the first) is a Tab stop.
			(el) =>
				!(el instanceof HTMLInputElement && el.type === 'radio') ||
				el.checked ||
				!dialog!.querySelector(`input[type=radio][name="${el.name}"]:checked`)
		);
	}

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) {
			opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
			dialog.showModal();
			const target =
				(initialFocus && dialog.querySelector<HTMLElement>(initialFocus)) || focusables()[0];
			target?.focus();
		} else if (!open && dialog.open) {
			dialog.close();
		}
	});

	function handleClose() {
		// Fired by dialog.close(): give the focus back to whoever opened it.
		opener?.focus();
		opener = null;
	}

	function handleCancel(event: Event) {
		// Esc: let the owner decide, so `open` stays the single source of truth.
		event.preventDefault();
		open = false;
		onclose?.();
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key !== 'Tab') return;
		const items = focusables();
		if (items.length === 0) return;
		const first = items[0];
		const last = items[items.length - 1];
		if (event.shiftKey && document.activeElement === first) {
			event.preventDefault();
			last.focus();
		} else if (!event.shiftKey && document.activeElement === last) {
			event.preventDefault();
			first.focus();
		}
	}
</script>

<dialog
	bind:this={dialog}
	class="dialog"
	data-size={size}
	aria-labelledby={`${id}-title`}
	aria-describedby={description ? `${id}-description` : undefined}
	oncancel={handleCancel}
	onclose={handleClose}
	onkeydown={handleKeydown}
>
	{#if open}
		<div class="header">
			{#if icon}<span class="icon"><Icon {icon} size="22" /></span>{/if}
			<div class="heading">
				<h2 id={`${id}-title`}>{title}</h2>
				{#if description}<p id={`${id}-description`}>{description}</p>{/if}
			</div>
		</div>
		{@render children?.()}
		{#if actions}<div class="actions">{@render actions()}</div>{/if}
	{/if}
</dialog>

<style>
	.dialog {
		box-sizing: border-box;
		width: calc(100% - var(--bz-space-48));
		max-width: var(--bz-dialog-md);
		max-height: calc(100% - var(--bz-space-56) * 2);
		margin: calc(var(--bz-space-40) * 3) auto auto;
		padding: var(--bz-space-26);
		border-radius: var(--bz-radius-16);
		background: var(--bz-bg-surface);
		border: var(--bz-stroke-1) solid var(--bz-border-strong);
		box-shadow: var(--bz-shadow-dialog);
		color: var(--bz-text-primary);
	}

	.dialog[open] {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-18);
	}

	.dialog[data-size='sm'] {
		max-width: var(--bz-dialog-sm);
	}

	.dialog::backdrop {
		background: var(--bz-overlay-scrim);
	}

	.header {
		display: flex;
		align-items: flex-start;
		gap: var(--bz-space-14);
	}

	.icon {
		display: flex;
		align-items: center;
		justify-content: center;
		flex: none;
		width: var(--bz-target-min);
		height: var(--bz-target-min);
		border-radius: var(--bz-radius-12);
		background: var(--bz-danger-icon-surface);
		color: var(--bz-danger);
	}

	.heading {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-6);
	}

	h2 {
		margin: 0;
		font-size: var(--bz-type-size-20);
		font-weight: var(--bz-type-weight-bold);
		line-height: var(--bz-type-line-height-tight);
	}

	p {
		margin: 0;
		font-size: var(--bz-type-size-14);
		line-height: var(--bz-type-line-height-snug);
		color: var(--bz-text-secondary);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--bz-space-10);
	}
</style>
