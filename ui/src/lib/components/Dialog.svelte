<!--
  Modal dialog (add-base-components, D5) on a native <dialog> opened with showModal(): the rest
  of the page is inert and Esc fires `cancel`. On top of that, Tab cycles inside the dialog, the
  focus goes back to the element that opened it, and clicking the scrim does NOT close it, so a
  deletion confirmation is never lost by accident.

  add-deletion-dialog (D3): `locked` keeps it open on Esc while an operation that cannot be
  stopped runs (the focus goes to the dialog itself); `returnFocus` gives the element to focus on
  close when the one that opened it is gone; a new `contentKey` puts the focus back on
  `initialFocus` (or the first element) when the content changes.

  add-empty-trash: `iconTone` `accent` draws the icon box in the accent colour, for a dialog that
  does not delete anything (the Trash cannot be read: it is opened in Finder instead).

  improve-dialog-close-and-focus: a close button («X», named `closeLabel`) at the top right does
  exactly what Esc does and is not drawn while `locked`. On opening, and when `contentKey` changes,
  the focus goes to the dialog itself: no button or option is focused or highlighted (WebKit would
  paint the focus ring on a button focused from code), and Enter does nothing. Tab is handled here
  in full, so the first Tab reaches the X in WebKit and in WebView2 alike.
-->
<script lang="ts">
	import { tick, type Component, type Snippet } from 'svelte';
	import X from '@lucide/svelte/icons/x';
	import Icon from './Icon.svelte';
	import IconButton from './IconButton.svelte';

	type Props = {
		open?: boolean;
		title: string;
		/** Short text under the title. */
		description?: string;
		/** Icon in a danger box next to the title (e.g. empty the Trash). */
		icon?: Component<{ size?: number; strokeWidth?: number; class?: string }>;
		/** Colour of the icon box: `danger` (deleting) or `accent` (nothing is deleted). */
		iconTone?: 'danger' | 'accent';
		size?: 'sm' | 'md' | 'lg';
		/** Accessible name of the close button at the top right («Cerrar» / «Close»). */
		closeLabel: string;
		/** Called when the dialog asks to close (Esc or the X). The owner sets `open` to false. */
		onclose?: () => void;
		/** Esc does nothing and there is no X (e.g. while deleting). */
		locked?: boolean;
		/** Where the focus goes on close if the element that opened the dialog is gone. */
		returnFocus?: () => HTMLElement | null | undefined;
		/** Changing it while open puts the focus back on the dialog (the content changed). */
		contentKey?: unknown;
		children?: Snippet;
		actions?: Snippet;
	};

	let {
		open = $bindable(false),
		title,
		description,
		icon,
		iconTone = 'danger',
		size = 'md',
		closeLabel,
		onclose,
		locked = false,
		returnFocus,
		contentKey,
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

	// The dialog itself, never a button: nothing is highlighted and Enter confirms nothing. The
	// title (aria-labelledby) and the description are what a screen reader announces.
	function focusInside() {
		dialog?.focus();
	}

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) {
			opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
			dialog.showModal();
			focusInside();
		} else if (!open && dialog.open) {
			dialog.close();
		}
	});

	// New content (another step of the same dialog): the focused element may be gone.
	let lastKey: { value: unknown } | undefined;
	$effect(() => {
		const key = contentKey;
		const changed = lastKey !== undefined && lastKey.value !== key;
		lastKey = { value: key };
		if (changed && open && dialog?.open) void tick().then(focusInside);
	});

	function handleClose() {
		// Fired by dialog.close(): give the focus back to whoever opened it, or to the fallback.
		// A button disabled meanwhile (e.g. «Revisar y borrar…» with nothing left) cannot take it.
		const known =
			opener && opener !== document.body && opener.isConnected && !opener.matches(':disabled');
		const target = known ? opener : returnFocus?.();
		target?.focus();
		opener = null;
	}

	// Esc and the X: let the owner decide, so `open` stays the single source of truth.
	function requestClose() {
		if (locked) return;
		open = false;
		onclose?.();
	}

	function handleCancel(event: Event) {
		event.preventDefault();
		requestClose();
	}

	// Every Tab moves through the dialog's own list, wrapping around: WebKit skips buttons with
	// Tab unless macOS has keyboard navigation turned on, and from the focused <dialog> the browser
	// could leave for the window's chrome. Arrow keys inside a radio group stay with the browser.
	function handleKeydown(event: KeyboardEvent) {
		if (event.key !== 'Tab') return;
		event.preventDefault();
		const items = focusables();
		if (items.length === 0) return;
		const index = items.indexOf(document.activeElement as HTMLElement);
		const next =
			index === -1
				? event.shiftKey
					? items.length - 1
					: 0
				: (index + (event.shiftKey ? -1 : 1) + items.length) % items.length;
		items[next].focus();
	}
</script>

<dialog
	bind:this={dialog}
	class="dialog"
	data-size={size}
	aria-labelledby={`${id}-title`}
	aria-describedby={description ? `${id}-description` : undefined}
	aria-busy={locked || undefined}
	tabindex="-1"
	oncancel={handleCancel}
	onclose={handleClose}
	onkeydown={handleKeydown}
>
	{#if open}
		<div class="header">
			{#if icon}<span class="icon" data-tone={iconTone}><Icon {icon} size="22" /></span>{/if}
			<div class="heading">
				<h2 id={`${id}-title`}>{title}</h2>
				{#if description}<p id={`${id}-description`}>{description}</p>{/if}
			</div>
			{#if !locked}
				<span class="close">
					<IconButton icon={X} label={closeLabel} onclick={requestClose} />
				</span>
			{/if}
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
		/* Below its top margin and a bottom gap, so that a tall one (Settings with the AI,
		   add-ai-folder-explain) scrolls inside instead of leaving the window. */
		max-height: calc(100% - var(--bz-space-40) * 3 - var(--bz-space-24));
		overflow-y: auto;
		margin: calc(var(--bz-space-40) * 3) auto auto;
		padding: var(--bz-space-26);
		border-radius: var(--bz-radius-16);
		background: var(--bz-bg-surface);
		border: var(--bz-stroke-1) solid var(--bz-border-strong);
		box-shadow: var(--bz-shadow-dialog);
		color: var(--bz-text-primary);
	}

	/* Focused only while locked, with nothing else to focus: the title is what is announced. */
	.dialog:focus {
		outline: none;
	}

	.dialog[open] {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-18);
	}

	.dialog[data-size='sm'] {
		max-width: var(--bz-dialog-sm);
	}

	.dialog[data-size='lg'] {
		max-width: var(--bz-dialog-lg);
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

	.icon[data-tone='accent'] {
		background: var(--bz-accent-icon-surface);
		color: var(--bz-accent);
	}

	.heading {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: var(--bz-space-6);
		min-width: 0;
	}

	/* Top right, pulled into the padding so that the title keeps its width and position. */
	.close {
		flex: none;
		margin-top: calc(var(--bz-space-8) * -1);
		margin-right: calc(var(--bz-space-8) * -1);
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
