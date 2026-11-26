<!--
  List of unreadable folders by reason (add-explorer-scan-notices, D4): the box of
  docs/design-hifi/02.8-lista-por-motivo.png and 03.65-avisos-sin-permiso.png, shared by Analizando
  and the Explorer. Each group has its title (shown only when there are several: with one, the
  dialog's title names it), the paths in the monospace font (the full one in the tooltip) and
  «Y N más.» when some are left out. It scrolls inside `dialog.list-max` and is focusable, so the
  keyboard can scroll it. Texts come already written and formatted.
-->
<script lang="ts">
	type Group = {
		/** Stable key, e.g. `restricted` or `rest`. */
		id: string;
		/** «193 carpetas protegidas por macOS». */
		title: string;
		/** Each folder's full path and how it is shown (`~` on macOS). */
		items: { path: string; label: string }[];
		/** «Y 187 más.», or `null` when every one is listed. */
		more: string | null;
	};

	type Props = {
		/** Accessible name of the box, e.g. «Carpetas sin permiso de lectura». */
		label: string;
		groups: Group[];
		[key: `data-${string}`]: unknown;
	};

	let { label, groups, ...rest }: Props = $props();
</script>

<!-- Focusable so the list can be scrolled with the keyboard. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="unreadable" tabindex="0" role="group" aria-label={label} {...rest}>
	{#each groups as group (group.id)}
		<section class="group" aria-label={group.title} data-testid={`unreadable-${group.id}`}>
			{#if groups.length > 1}
				<h3 class="group-title">{group.title}</h3>
			{/if}
			<ul class="paths bz-mono">
				{#each group.items as item (item.path)}
					<li title={item.path}>{item.label}</li>
				{/each}
			</ul>
			{#if group.more}
				<p class="more">{group.more}</p>
			{/if}
		</section>
	{/each}
</div>

<style>
	.unreadable {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-8);
		max-height: var(--bz-dialog-list-max);
		padding: var(--bz-space-12) var(--bz-space-16);
		overflow-y: auto;
		border-radius: var(--bz-radius-10);
		background: var(--bz-bg-code);
		font-size: var(--bz-type-size-13);
		color: var(--bz-text-body);
	}

	.group,
	.paths {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-8);
	}

	.paths {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.group-title {
		margin: var(--bz-space-4) 0 0;
		font-size: var(--bz-type-size-13);
		font-weight: var(--bz-type-weight-semibold);
		color: var(--bz-text-primary);
	}

	.paths li {
		flex: none;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.more {
		margin: 0;
		color: var(--bz-text-secondary);
	}
</style>
