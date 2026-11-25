<!--
  Explorer (add-icicle-explorer, D5): the scanned drive as an icicle. Header (back to Drives,
  drive, when and how many files, «Análisis parcial», «Reanalizar»), drive space (used / free),
  breadcrumbs, icicle, legend and, on the right, the selection card and (add-folder-panel, D7)
  the panel with the children of the focus. The icicle and the list share the selection and the
  context menu («Mostrar en Finder / el Explorador», «Copiar ruta»), whose results are told in a
  toast. States: docs/design-hifi/03.9–03.41. Everything comes from the tree the backend keeps
  for `scanId`.

  The deletion cart (add-deletion-cart): a checkbox on each row, «Marcar para borrar» in the
  menu and Espacio in the icicle and the list mark folders and large files; marked blocks are
  striped, marked rows struck through, the drive bar gains «Marcado» and «libre tras borrar», and
  the «Para borrar» bar is always at the foot (with how to mark while it is empty, so that the
  list never changes size). Nothing is deleted here.
-->
<script lang="ts" module>
	/** `kind.cache` → `var(--bz-kind-cache)`. */
	function cssToken(name: string): string {
		return `var(--bz-${name.replaceAll('.', '-')})`;
	}

	/**
	 * Frame times of the icicle, for the RNF-2 measurement in the browser (ui/e2e/perf.test.ts).
	 * Only with the simulated backend: the real app never exposes it.
	 */
	type Stats = { frames: number[]; navigations: number[] };
	function stats(): Stats | undefined {
		return (window as unknown as { __barrenderoIcicleStats?: Stats }).__barrenderoIcicleStats;
	}

	function recordFrame(ms: number) {
		stats()?.frames.push(ms);
	}
</script>

<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount, tick } from 'svelte';
	import ArrowUp from '@lucide/svelte/icons/arrow-up';
	import Brush from '@lucide/svelte/icons/brush';
	import Copy from '@lucide/svelte/icons/copy';
	import Folder from '@lucide/svelte/icons/folder';
	import Lock from '@lucide/svelte/icons/lock';
	import SquareCheck from '@lucide/svelte/icons/square-check';
	import X from '@lucide/svelte/icons/x';
	import {
		Badge,
		Breadcrumbs,
		Button,
		CartBar,
		ContextMenu,
		FolderRow,
		Icon,
		IconButton,
		Legend,
		Toast,
		UsageBar,
		type MenuItem
	} from '#lib/components/index.ts';
	import { tokens } from '#lib/design/tokens.ts';
	import { driveName } from '#lib/drives/labels.ts';
	import {
		blockMarkTarget,
		chainOfChild,
		markReason,
		markedBlocks,
		type MarkTarget
	} from '#lib/explore/cart.ts';
	import { listKey } from '#lib/explore/list-keys.ts';
	import {
		blockTarget,
		panel as panelOf,
		rowCard,
		rowTarget,
		type MenuTarget,
		type PanelRow
	} from '#lib/explore/panel.ts';
	import { DEPTH, Explorer, sameSelection } from '#lib/explore/state.svelte.ts';
	import { scanTime } from '#lib/explore/scan-time.ts';
	import {
		blockLabel,
		blockName,
		crumbs,
		headerMeta,
		legendItems,
		nodePath,
		selectionCard
	} from '#lib/explore/texts.ts';
	import { isWindowsPath } from '#lib/format/path.ts';
	import { formatCount } from '#lib/format/number.ts';
	import { formatBytes } from '#lib/format/size.ts';
	import { i18n } from '#lib/i18n/index.svelte.ts';
	import { getBackend, type NodeId } from '#lib/ipc/index.ts';
	import type { ActionError, Backend } from '#lib/ipc/types.ts';
	import Icicle from '#lib/viz/icicle/Icicle.svelte';

	const t = $derived(i18n.t);
	const language = $derived(i18n.language);
	const scanId = Number(page.params.scanId);

	let explorer = $state<Explorer>();
	/** Time the page was opened, for «Analizado hace…» (it does not tick while open). */
	const openedAt = Date.now();

	const summary = $derived(explorer?.summary);
	const view = $derived(explorer?.view);
	const drive = $derived(explorer?.drive);
	const rootName = $derived(drive ? driveName(t, drive) : (summary?.rootPath ?? ''));
	const isRoot = $derived(explorer?.isRoot ?? true);
	const finishedAt = scanTime(scanId);

	const meta = $derived(
		summary
			? headerMeta(
					t,
					language,
					summary.files,
					finishedAt === undefined ? undefined : openedAt - finishedAt
				)
			: ''
	);
	const focusName = $derived(view ? blockName(t, view.nodes[0], rootName, isRoot) : '');
	const panel = $derived(
		view && explorer?.children
			? panelOf(
					t,
					language,
					explorer.children,
					{
						name: focusName,
						bytes: view.nodes[0].bytes,
						kind: view.nodes[0].kind
					},
					explorer.cart,
					chainOfChild(view)
				)
			: undefined
	);
	/** The folder above the focus, for the panel's «Subir a …» button; none at the root. */
	const parentName = $derived(view ? crumbs(view, rootName).at(-2)?.label : undefined);
	/** Row of the selection in the list, or -1 (the focus, or a block deeper than its children). */
	const selectedRow = $derived(
		panel && explorer
			? panel.rows.findIndex((row) => sameSelection(row.selection, explorer!.selection))
			: -1
	);
	const card = $derived.by(() => {
		if (!view || !summary || !explorer) return undefined;
		const selected = explorer.selected;
		if (selected !== undefined) {
			return selectionCard(
				t,
				language,
				view,
				selected,
				{ name: rootName, path: summary.rootPath, isRoot },
				drive?.space?.totalBytes
			);
		}
		// A child too small for a block, selected in the list.
		const row = panel?.rows[selectedRow];
		return row
			? rowCard(t, language, view, row, summary.rootPath, drive?.space?.totalBytes)
			: undefined;
	});
	/** «Mostrar en Finder» or «Mostrar en el Explorador», after the scanned drive. */
	const os = $derived(summary && isWindowsPath(summary.rootPath) ? 'windows' : 'macos');
	const space = $derived(drive?.space);
	/** Blocks of the view that are marked or inside a marked folder (striped). */
	const marked = $derived(view && explorer ? markedBlocks(explorer.cart, view) : new Set<number>());
	const markedBytes = $derived(explorer?.markedBytes ?? 0);
	/** What the screen reader hears when something is marked or unmarked. */
	let cartAnnouncement = $state('');

	let backend: Backend | undefined;
	/** The screen, for the menu's coordinates and bounds. */
	let screen: HTMLElement | undefined = $state();
	let screenWidth = $state(0);
	let screenHeight = $state(0);
	/** The open context menu: where, on what, and who gets the focus back. */
	let menu = $state<
		| {
				x: number;
				y: number;
				target: MenuTarget;
				origin: HTMLElement;
				/** What «Marcar para borrar» marks; its id is `undefined` for the loose files. */
				mark: MarkTarget;
		  }
		| undefined
	>();
	const menuItems: MenuItem[] = $derived.by(() => {
		const items: MenuItem[] = [];
		if (menu && explorer) {
			const own = menu.mark.id !== undefined && explorer.isMarked(menu.mark.id);
			const reason = own ? undefined : markReason(explorer.cart, menu.mark);
			items.push({
				id: 'mark',
				label: own ? t.explore.menu.unmark : t.explore.menu.mark,
				icon: SquareCheck,
				shortcut: t.explore.menu.spaceKey,
				disabled: reason !== undefined,
				detail: reason && t.explore.cart.reasons[reason]
			});
		}
		items.push(
			{ id: 'show', label: t.os.showInFileManager[os], icon: Folder },
			{ id: 'copy', label: t.explore.menu.copyPath, icon: Copy }
		);
		return items;
	});
	/** Height of the «Para borrar» bar, so that a toast goes above it. */
	let cartHeight = $state(0);
	let notice = $state<{ variant: 'success' | 'error'; title: string; detail?: string }>();
	let noticeTimer: ReturnType<typeof setTimeout> | undefined;

	onMount(() => {
		(async () => {
			backend = await getBackend();
			const next = new Explorer(backend, scanId);
			explorer = next;
			await next.load();
		})();
	});

	// Time from asking for a view to having it, for the same measurement.
	$effect(() => {
		const last = explorer?.lastNavigation;
		if (last) stats()?.navigations.push(last.ms);
	});

	async function back() {
		await explorer?.close();
		goto(resolve('/'));
	}

	async function rescan() {
		const id = drive?.id ?? summary?.rootPath;
		await explorer?.close();
		if (id) goto(resolve('/scan/[id]', { id: encodeURIComponent(id) }));
		else goto(resolve('/'));
	}

	function enter(id: NodeId) {
		menu = undefined;
		explorer?.focus(id);
	}

	function openMenu(
		target: MenuTarget,
		mark: MarkTarget,
		clientX: number,
		clientY: number,
		origin: HTMLElement
	) {
		const rect = screen?.getBoundingClientRect();
		if (!rect) return;
		menu = { x: clientX - rect.left, y: clientY - rect.top, target, origin, mark };
	}

	/**
	 * Marks or unmarks `target` (a checkbox, «Marcar para borrar» or Espacio) and tells the
	 * screen reader; if it cannot be marked, it says why (add-deletion-cart, D5). Never deletes.
	 */
	function toggleMark(target: MarkTarget | undefined) {
		if (!explorer || !target) return;
		const own = target.id !== undefined && explorer.isMarked(target.id);
		const reason = own ? undefined : markReason(explorer.cart, target);
		if (reason) {
			cartAnnouncement = t.explore.cart.reasons[reason];
			return;
		}
		explorer.toggleMark(target);
		const total = formatBytes(explorer.markedBytes, language);
		cartAnnouncement = own
			? t.explore.cart.announceUnmarked(target.name, total)
			: t.explore.cart.announceMarked(target.name, total);
	}

	/** The chip's remove button: takes a mark out of the cart. */
	function unmark(id: NodeId) {
		if (!explorer) return;
		const name = explorer.cart.marks.find((m) => m.id === id)?.name ?? '';
		explorer.unmark(id);
		cartAnnouncement = t.explore.cart.announceUnmarked(
			name,
			formatBytes(explorer.markedBytes, language)
		);
		// The last chip is gone: the focus goes back to the list (or the icicle).
		if (explorer.cart.marks.length === 0) {
			void tick().then(() =>
				(
					screen?.querySelector<HTMLElement>('[role="option"][tabindex="0"]') ??
					screen?.querySelector<HTMLElement>('.block[tabindex="0"]')
				)?.focus()
			);
		}
	}

	/** «Otros ficheros» of the list has no mark target: its menu says why it cannot be marked. */
	function looseTarget(row: PanelRow): MarkTarget {
		return {
			id: undefined,
			name: row.name,
			bytes: row.bytes,
			kind: row.kind,
			isFile: false,
			protected: false,
			chain: view ? chainOfChild(view) : []
		};
	}

	function closeMenu() {
		const origin = menu?.origin;
		menu = undefined;
		origin?.focus();
	}

	function tell(next: { variant: 'success' | 'error'; title: string; detail?: string }) {
		clearTimeout(noticeTimer);
		notice = next;
		// Errors stay until closed; a success goes away by itself.
		if (next.variant === 'success') {
			noticeTimer = setTimeout(() => (notice = undefined), tokens.motion.toast.duration);
		}
	}

	async function act(id: string) {
		const target = menu?.target;
		const mark = menu?.mark;
		closeMenu();
		if (id === 'mark') {
			toggleMark(mark);
			return;
		}
		if (!target || !backend) return;
		try {
			if (id === 'show') {
				await backend.revealInFileManager(scanId, target.node);
			} else {
				await backend.copyPath(scanId, target.node);
				tell({ variant: 'success', title: t.explore.copied, detail: target.header.path });
			}
		} catch (error) {
			const code = (error as Partial<ActionError> | null)?.code;
			if (code === 'scanNotOpen') explorer?.lost();
			else if (code === 'pathGone') {
				tell({
					variant: 'error',
					title: t.explore.actionErrors.pathGone,
					detail: t.explore.actionErrors.pathGoneText(target.name)
				});
			} else if (code === 'noSuchNode') {
				tell({ variant: 'error', title: t.explore.actionErrors.noSuchNode });
			} else {
				const detail = (error as { detail?: string } | null)?.detail;
				tell({ variant: 'error', title: t.explore.actionErrors.failed, detail });
			}
		}
	}

	function rowElement(index: number): HTMLElement | null | undefined {
		return screen?.querySelector<HTMLElement>(`[data-row="${index}"] [role="option"]`);
	}

	function onrowkey(event: KeyboardEvent, index: number, row: PanelRow) {
		if (!panel || !view || !summary) return;
		if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
			event.preventDefault();
			explorer?.selectNode(row.selection);
			const origin = event.currentTarget as HTMLElement;
			const rect = origin.getBoundingClientRect();
			openMenu(
				rowTarget(view, row, summary.rootPath, focusName),
				row.target ?? looseTarget(row),
				rect.left,
				rect.bottom,
				origin
			);
			return;
		}
		const action = listKey(event.key, index, panel.rows.length, row.enter !== undefined);
		if (!action) return;
		event.preventDefault();
		if (action.type === 'select') {
			explorer?.selectNode(panel.rows[action.index].selection);
			tick().then(() => {
				const next = rowElement(action.index);
				next?.focus();
				next?.scrollIntoView({ block: 'nearest' });
			});
		} else if (action.type === 'enter' && row.enter !== undefined) {
			enter(row.enter);
		} else if (action.type === 'up') {
			menu = undefined;
			explorer?.up();
		} else if (action.type === 'mark') {
			toggleMark(row.target ?? looseTarget(row));
		}
	}
</script>

<main
	class="screen"
	bind:this={screen}
	bind:clientWidth={screenWidth}
	bind:clientHeight={screenHeight}
>
	<header class="header">
		<div class="identity">
			<button type="button" class="logo" aria-label={t.common.backToDrives} onclick={back}>
				<Icon icon={Brush} size="22" />
			</button>
			{#if explorer?.status === 'ready' && summary}
				<h1 class="drive" title={rootName}>{rootName}</h1>
				<span class="meta" data-testid="explore-meta">{meta}</span>
				{#if !summary.complete}
					<Badge variant="review">{t.explore.partial}</Badge>
				{/if}
			{:else if explorer?.status !== 'error'}
				<span class="skeleton-line title" aria-hidden="true"></span>
				<span class="skeleton-line meta-line" aria-hidden="true"></span>
			{/if}
		</div>
		{#if explorer?.status === 'ready'}
			<Button onclick={rescan}>{t.explore.rescan}</Button>
		{/if}
	</header>

	{#if explorer?.status === 'error'}
		<section class="empty" data-testid="explore-error">
			<h1 class="empty-title">
				{explorer.error === 'scanNotOpen' ? t.explore.noneTitle : t.explore.errorTitle}
			</h1>
			<p class="secondary">
				{#if explorer.error === 'scanNotOpen'}
					{t.explore.noneText}
				{:else if explorer.error && explorer.error !== 'unknown'}
					{t.explore.treeErrors[explorer.error]}
				{/if}
			</p>
			<div><Button onclick={back}>{t.common.backToDrives}</Button></div>
		</section>
	{:else if explorer?.status === 'ready' && view && summary && card}
		{#if space}
			<section class="panel space" aria-label={t.explore.space} data-testid="explore-space">
				<div class="free">
					<span class="free-size bz-mono">{formatBytes(space.availableBytes, language)}</span>
					<span class="secondary">{t.explore.freeOf(formatBytes(space.totalBytes, language))}</span>
					{#if markedBytes > 0}
						<span class="free-after" data-testid="free-after">
							{t.explore.cart.freeAfter(formatBytes(space.availableBytes + markedBytes, language))}
						</span>
					{/if}
				</div>
				<UsageBar
					mode="stacked"
					total={space.totalBytes}
					used={Math.max(space.usedBytes - markedBytes, 0)}
					marked={markedBytes}
					label={markedBytes > 0
						? t.explore.cart.usageSummary(
								formatBytes(Math.max(space.usedBytes - markedBytes, 0), language),
								formatBytes(markedBytes, language),
								formatBytes(space.availableBytes, language),
								formatBytes(space.totalBytes, language)
							)
						: t.explore.usageSummary(
								formatBytes(space.usedBytes, language),
								formatBytes(space.availableBytes, language),
								formatBytes(space.totalBytes, language)
							)}
				/>
				<div class="space-legend">
					<span class="key">
						<span class="swatch used" aria-hidden="true"></span>{t.explore.used}
						<span>{formatBytes(Math.max(space.usedBytes - markedBytes, 0), language)}</span>
					</span>
					<span class="key">
						<span class="swatch marked-swatch" aria-hidden="true"></span>{t.explore.cart.marked}
						<span>{formatBytes(markedBytes, language)}</span>
					</span>
					<span class="key">
						<span class="swatch free-swatch" aria-hidden="true"></span>{t.explore.free}
						<span>{formatBytes(space.availableBytes, language)}</span>
					</span>
				</div>
			</section>
		{/if}

		<div class="body">
			<section class="map" aria-label={t.explore.map}>
				<Breadcrumbs
					label={t.common.breadcrumbs}
					items={crumbs(view, rootName).map((c) => ({ id: String(c.id), label: c.label }))}
					onselect={(id) => explorer?.focus(Number(id))}
				/>
				<Icicle
					{view}
					selected={explorer.selected}
					depth={DEPTH}
					canGoUp={!isRoot}
					label={t.explore.map}
					texts={{
						root: rootName,
						other: t.explore.otherFiles,
						size: (bytes) => formatBytes(bytes, language)
					}}
					blockLabel={(i) =>
						blockLabel(t, language, view.nodes[i], rootName, isRoot, marked.has(i))}
					{marked}
					onmark={(i) => {
						explorer?.select(i);
						toggleMark(blockMarkTarget(view, i));
					}}
					tooltip={(i) => ({
						name: blockName(t, view.nodes[i], rootName, isRoot),
						size: formatBytes(view.nodes[i].bytes, language),
						path: nodePath(view, i, summary.rootPath)
					})}
					announcement={t.explore.showing(focusName)}
					onselect={(i) => explorer?.select(i)}
					onenter={enter}
					onup={() => {
						menu = undefined;
						explorer?.up();
					}}
					oncontextmenu={(i, x, y, origin) => {
						explorer?.select(i);
						openMenu(
							blockTarget(t, language, view, i, {
								name: rootName,
								path: summary.rootPath,
								isRoot
							}),
							blockMarkTarget(view, i),
							x,
							y,
							origin
						);
					}}
					onframe={(ms) => recordFrame(ms)}
				/>
				<div class="foot">
					<Legend
						label={t.explore.legend}
						items={legendItems(t)}
						fileLabel={t.explore.fileLegend}
					/>
					<span class="secondary hint">{t.explore.hint}</span>
				</div>
			</section>

			<aside class="side" aria-label={t.explore.selection}>
				<section class="panel selection" data-testid="selection-card">
					<div class="selection-head">
						<span class="swatch big" aria-hidden="true" style:background={cssToken(card.color)}
						></span>
						<h2 class="selection-name" title={card.name}>{card.name}</h2>
						{#if card.isFile}
							<Badge>{t.explore.file}</Badge>
						{/if}
					</div>
					<span class="selection-path bz-mono" title={card.path}>{card.path}</span>
					<div class="selection-figures">
						<strong class="selection-size bz-mono">{card.size}</strong>
						<span class="selection-detail">{card.detail}</span>
					</div>
					{#if card.protected}
						<p class="selection-protected" data-testid="selection-protected">
							<Icon icon={Lock} size="14" />
							{t.explore.protected.card}
						</p>
					{/if}
				</section>
				{#if panel}
					<section class="panel children" data-testid="children-panel">
						{#if parentName !== undefined}
							<!-- «↑ Users» on its own line, so that the title never moves (update-panel-navigation, D3). -->
							<div class="children-up">
								<Button
									variant="ghost"
									size="dense"
									icon={ArrowUp}
									aria-label={t.explore.panel.up(parentName)}
									title={parentName}
									onclick={() => {
										menu = undefined;
										explorer?.up();
									}}
								>
									{parentName}
								</Button>
							</div>
						{/if}
						<div class="children-head" class:below-up={parentName !== undefined}>
							<h3 class="children-title" title={panel.title}>{panel.title}</h3>
							{#if panel.count}<span class="children-count">{panel.count}</span>{/if}
						</div>
						{#if panel.rows.length === 0}
							<p class="secondary children-empty">{t.explore.panel.empty}</p>
						{:else}
							<ul class="rows" role="listbox" aria-label={panel.listLabel}>
								{#each panel.rows as row, index (row.key)}
									<FolderRow
										data-row={index}
										color={row.color}
										name={row.name}
										size={row.size}
										fraction={row.fraction}
										label={row.label}
										icon={row.icon}
										openable={row.enter !== undefined}
										dim={row.dim}
										selected={index === selectedRow}
										tabindex={index === Math.max(selectedRow, 0) ? 0 : -1}
										lockLabel={row.locked ? t.explore.protected.label : undefined}
										marked={row.marked}
										mark={row.target
											? {
													checked: row.marked,
													disabled: row.reason !== undefined,
													label: t.explore.cart.checkbox(row.name),
													ontoggle: () => toggleMark(row.target)
												}
											: undefined}
										onselect={() => explorer?.selectNode(row.selection)}
										onopen={() => row.enter !== undefined && enter(row.enter)}
										oncontextmenu={(event) => {
											event.preventDefault();
											explorer?.selectNode(row.selection);
											openMenu(
												rowTarget(view, row, summary.rootPath, focusName),
												row.target ?? looseTarget(row),
												event.clientX,
												event.clientY,
												event.currentTarget as HTMLElement
											);
										}}
										onkeydown={(event) => onrowkey(event, index, row)}
									/>
								{/each}
							</ul>
						{/if}
						{#if panel.rest}
							<p class="children-rest" data-testid="children-rest">
								<span>{panel.rest.label}</span>
								<span class="bz-mono">{panel.rest.size}</span>
							</p>
						{/if}
					</section>
				{/if}
			</aside>
		</div>

		<!-- Always there, so that the list never changes size when the first item is marked. -->
		<div class="cart" bind:clientHeight={cartHeight} data-testid="cart-bar">
			<CartBar
				title={t.explore.cart.title}
				total={formatBytes(markedBytes, language)}
				items={explorer.cart.marks.map((m) => ({
					id: m.id,
					label: m.name,
					detail: formatBytes(m.bytes, language),
					removeLabel: t.explore.cart.remove(m.name)
				}))}
				listLabel={t.explore.cart.list}
				more={(hidden) => ({
					label: t.explore.cart.more(formatCount(hidden, language)),
					ariaLabel: t.explore.cart.moreLabel(hidden, formatCount(hidden, language))
				})}
				lessLabel={t.explore.cart.less}
				empty={t.explore.cart.empty}
				actionLabel={t.explore.cart.review}
				actionDisabled
				onremove={(id) => unmark(Number(id))}
			/>
		</div>

		{#if menu}
			<ContextMenu
				data-testid="context-menu"
				x={menu.x}
				y={menu.y}
				bounds={{ width: screenWidth, height: screenHeight }}
				header={menu.target.header}
				items={menuItems}
				label={t.explore.menu.label(menu.target.header.name)}
				onselect={act}
				onclose={closeMenu}
			/>
		{/if}
	{:else}
		<div
			class="loading"
			aria-busy="true"
			aria-label={t.explore.loading}
			data-testid="explore-loading"
		>
			<div class="panel space" aria-hidden="true">
				<span class="skeleton-line big-line"></span>
				<span class="skeleton-line bar-line"></span>
				<span class="skeleton-line legend-line"></span>
			</div>
			<div class="body" aria-hidden="true">
				<div class="map">
					<span class="skeleton-line crumb-line"></span>
					<div class="skeleton-icicle">
						<span class="skeleton-row r0"></span>
						<span class="skeleton-row r1"></span>
						<span class="skeleton-row r2"></span>
						<span class="skeleton-row r3"></span>
					</div>
				</div>
				<div class="side panel">
					<span class="skeleton-line title"></span>
					<span class="skeleton-line meta-line"></span>
					<span class="skeleton-line size-line"></span>
				</div>
			</div>
		</div>
	{/if}

	<p class="visually-hidden" aria-live="polite" data-testid="cart-announcer">{cartAnnouncement}</p>

	<div
		class="notice"
		data-testid="explore-notice"
		aria-live="polite"
		style:bottom={cartHeight
			? `calc(${cartHeight}px + var(--bz-space-40) + var(--bz-space-12))`
			: undefined}
	>
		{#if notice}
			<Toast variant={notice.variant} title={notice.title}>
				{#if notice.detail}<span class:bz-mono={notice.variant === 'success'}>
						{notice.detail}
					</span>{/if}
				{#snippet actions()}
					<IconButton icon={X} label={t.explore.closeNotice} onclick={() => (notice = undefined)} />
				{/snippet}
			</Toast>
		{/if}
	</div>
</main>

<style>
	/*
	 * The screen is as tall as the window (add-folder-panel): the right column never goes past
	 * it and the list of children scrolls inside the panel, so a maximized window has no page
	 * scroll. Only a window too low for the icicle scrolls.
	 */
	.screen {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-20);
		box-sizing: border-box;
		height: 100dvh;
		padding: var(--bz-space-24) var(--bz-space-32) var(--bz-space-40);
	}

	.header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--bz-space-12) var(--bz-space-20);
	}

	.identity {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--bz-space-12);
		min-width: 0;
	}

	.logo {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: var(--bz-tile-md);
		height: var(--bz-tile-md);
		padding: 0;
		border: none;
		border-radius: var(--bz-radius-10);
		background: var(--bz-accent);
		color: var(--bz-text-inverse);
		cursor: pointer;
	}

	.logo:hover {
		background: var(--bz-accent-hover);
	}

	.drive {
		margin: 0;
		padding: 0 var(--bz-space-4);
		max-width: calc(var(--bz-dialog-md) - var(--bz-space-40));
		overflow: hidden;
		font-size: var(--bz-type-size-17);
		font-weight: var(--bz-type-weight-semibold);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.meta {
		font-size: var(--bz-type-size-13);
		color: var(--bz-text-secondary);
	}

	.secondary {
		margin: 0;
		color: var(--bz-text-secondary);
	}

	.panel {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-10);
		padding: var(--bz-space-18) var(--bz-space-20);
		border: var(--bz-stroke-1) solid var(--bz-border);
		border-radius: var(--bz-radius-14);
		background: var(--bz-bg-surface);
	}

	.free {
		display: flex;
		align-items: baseline;
		gap: var(--bz-space-10);
	}

	.free-size {
		font-size: var(--bz-type-size-28);
		font-weight: var(--bz-type-weight-bold);
		letter-spacing: var(--bz-type-tracking-tight);
	}

	.space-legend {
		display: flex;
		flex-wrap: wrap;
		gap: var(--bz-space-6) var(--bz-space-20);
		font-size: var(--bz-type-size-13);
		color: var(--bz-text-body);
	}

	.key {
		display: flex;
		align-items: center;
		gap: var(--bz-space-6);
	}

	.swatch {
		flex: none;
		width: var(--bz-space-10);
		height: var(--bz-space-10);
		border-radius: var(--bz-radius-3);
	}

	.swatch.used {
		background: var(--bz-usage-used);
	}

	.swatch.free-swatch {
		box-sizing: border-box;
		background: var(--bz-usage-free);
		border: var(--bz-stroke-1) solid var(--bz-border-hover);
	}

	.swatch.marked-swatch {
		background: var(--bz-usage-marked);
	}

	.free-after {
		margin-inline-start: auto;
		font-size: var(--bz-type-size-14);
		font-weight: var(--bz-type-weight-medium);
		color: var(--bz-accent);
	}

	.cart {
		flex: none;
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

	.swatch.big {
		width: var(--bz-space-12);
		height: var(--bz-space-12);
	}

	.body {
		display: flex;
		flex: 1 1 auto;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: var(--bz-space-20);
		min-height: 0;
	}

	.map {
		display: flex;
		flex: 999 1 calc(var(--bz-space-40) * 16);
		flex-direction: column;
		gap: var(--bz-space-12);
		min-width: 0;
	}

	.map :global(nav) {
		min-height: var(--bz-target-min);
	}

	.foot {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--bz-space-10) var(--bz-space-24);
		font-size: var(--bz-type-size-13);
	}

	.side {
		display: flex;
		flex: 1 1 calc(var(--bz-space-40) * 9);
		flex-direction: column;
		gap: var(--bz-space-14);
		min-width: 0;
		max-height: 100%;
	}

	.selection {
		gap: var(--bz-space-8);
		padding: var(--bz-space-18);
	}

	.selection-head {
		display: flex;
		align-items: center;
		gap: var(--bz-space-10);
		min-width: 0;
	}

	.selection-name {
		margin: 0;
		min-width: 0;
		overflow: hidden;
		font-size: var(--bz-type-size-18);
		font-weight: var(--bz-type-weight-semibold);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.selection-path {
		overflow: hidden;
		font-size: var(--bz-type-size-12);
		color: var(--bz-text-secondary);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.selection-figures {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--bz-space-20);
		font-size: var(--bz-type-size-13);
		color: var(--bz-text-body);
	}

	.selection-protected {
		display: flex;
		align-items: center;
		gap: var(--bz-space-6);
		margin: 0;
		font-size: var(--bz-type-size-13);
		color: var(--bz-text-secondary);
	}

	.selection-size {
		font-size: var(--bz-type-size-20);
		color: var(--bz-text-primary);
	}

	.children {
		gap: 0;
		min-height: 0;
		padding: 0;
		overflow: hidden;
	}

	.children-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--bz-space-8);
		padding: var(--bz-space-14) var(--bz-space-18) var(--bz-space-10);
	}

	.children-head.below-up {
		padding-top: var(--bz-space-6);
	}

	.children-up {
		display: flex;
		min-width: 0;
		padding: var(--bz-space-10) var(--bz-space-18) 0;
	}

	/* The ghost button's text lines up with the title below it. */
	.children-up :global(.button) {
		max-width: calc(100% + var(--bz-space-14));
		margin-inline-start: calc(-1 * var(--bz-space-14));
	}

	.children-title {
		flex: 1 1 auto;
		margin: 0;
		min-width: 0;
		overflow: hidden;
		font-size: var(--bz-type-size-13);
		font-weight: var(--bz-type-weight-semibold);
		letter-spacing: var(--bz-type-tracking-wide);
		text-overflow: ellipsis;
		text-transform: uppercase;
		white-space: nowrap;
		color: var(--bz-text-secondary);
	}

	.children-count {
		flex: none;
		font-size: var(--bz-type-size-13);
		color: var(--bz-text-secondary);
	}

	.children-empty {
		padding: var(--bz-space-4) var(--bz-space-18) var(--bz-space-18);
		font-size: var(--bz-type-size-14);
	}

	.rows {
		display: flex;
		flex: 0 1 auto;
		flex-direction: column;
		/* At least three rows; below that the page scrolls instead. */
		min-height: calc(var(--bz-target-min) * 3);
		margin: 0;
		padding: 0 var(--bz-space-6) var(--bz-space-8);
		overflow-y: auto;
	}

	.children-rest {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--bz-space-10);
		margin: 0;
		padding: var(--bz-space-12) var(--bz-space-18) var(--bz-space-14);
		border-top: var(--bz-stroke-1) solid var(--bz-border);
		font-size: var(--bz-type-size-14);
		color: var(--bz-text-secondary);
	}

	.children-rest .bz-mono {
		font-size: var(--bz-type-size-13);
	}

	.notice {
		position: fixed;
		left: var(--bz-space-32);
		bottom: var(--bz-space-24);
		z-index: 10;
	}

	.empty {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--bz-space-16);
		max-width: var(--bz-dialog-md);
		padding: var(--bz-space-40) var(--bz-space-16);
	}

	.empty-title {
		margin: 0;
		font-size: var(--bz-type-size-28);
		font-weight: var(--bz-type-weight-bold);
		letter-spacing: var(--bz-type-tracking-tight);
	}

	.loading {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-20);
	}

	.skeleton-line,
	.skeleton-row {
		display: block;
		border-radius: var(--bz-radius-6);
		background: var(--bz-bg-raised);
	}

	.skeleton-line.title {
		width: calc(var(--bz-space-40) * 4);
		height: var(--bz-space-20);
	}

	.skeleton-line.meta-line {
		width: calc(var(--bz-space-40) * 5);
		height: var(--bz-space-14);
	}

	.skeleton-line.big-line {
		width: calc(var(--bz-space-40) * 6.5);
		height: var(--bz-space-28);
	}

	.skeleton-line.bar-line {
		height: var(--bz-bar-md);
	}

	.skeleton-line.legend-line {
		width: calc(var(--bz-space-40) * 8.5);
		height: var(--bz-space-14);
	}

	.skeleton-line.crumb-line {
		width: calc(var(--bz-space-28) * 5);
		height: var(--bz-space-32);
	}

	.skeleton-line.size-line {
		width: calc(var(--bz-space-22) * 10);
		height: var(--bz-space-24);
	}

	.skeleton-icicle {
		display: flex;
		flex-direction: column;
		gap: var(--bz-icicle-gap);
		padding: var(--bz-icicle-gap);
		border-radius: var(--bz-radius-12);
		background: var(--bz-bg-sunken);
	}

	.skeleton-row.r0 {
		height: var(--bz-icicle-row-0);
	}

	.skeleton-row.r1 {
		height: var(--bz-icicle-row-1);
		background: var(--bz-bg-surface);
	}

	.skeleton-row.r2 {
		width: 72%;
		height: var(--bz-icicle-row-2);
		background: var(--bz-bg-surface);
	}

	.skeleton-row.r3 {
		width: 48%;
		height: var(--bz-icicle-row-3);
		background: var(--bz-bg-surface);
	}
</style>
