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

  The deletion (add-deletion-dialog): «Revisar y borrar…», ⌘⌫ on macOS and Supr on Windows open
  the confirmation (paths and Trash / permanent); the same dialog shows the progress, the result
  with problems or why nothing was deleted. A deletion without problems ends in a toast. The
  drive bar gains «En Papelera». States: docs/design-hifi/03.42–03.53.

  Undoing (add-undo-delete, D6): the toast after moving to the Trash offers «Deshacer» and stays
  until closed; undoing ends in «Restaurado desde la Papelera» or an error toast that says what
  stayed in the Trash. States: docs/design-hifi/03.54–03.58.

  The Trash of the drive (add-empty-trash, D6): «En Papelera» is the whole Trash of the drive
  when the backend knows it; «Vaciar Papelera…» in the drive bar and in the notice after moving
  to the Trash opens its confirmation (what was moved, what was already there, what will be
  freed), which shows «Vaciando…» while it runs and cannot be closed, and ends in a notice. When
  the Trash cannot be read (macOS without Full Disk Access) it offers to open it in Finder
  instead. States: docs/design-hifi/03.4, 03.5, 03.8 and 03.59–03.63.

  The scan's notices (add-explorer-scan-notices, D4): with unreadable folders, the header shows
  «N carpetas sin acceso», which opens «Avisos del análisis»: the notices of Analizando by reason,
  with the permission that may open them (System Settings on macOS, administrator on Windows, with
  its confirmation) or the suggestion to rescan once it is granted, the folders by reason and what
  the scan does not walk. Without unreadable folders the header shows nothing. States:
  docs/design-hifi/03.64–03.68.

  Scanning a folder again and the drift (add-folder-rescan, D5): «Volver a analizar esta carpeta»
  in the menu and the selection card (folders that are not the root) scans only that folder, with
  a dialog that shows what has been counted and can cancel it (it shows after a short wait, so a
  small folder does not flicker), and ends in a toast with the size before and now, or that it was
  gone. When the space in use of the drive moved away from what the scan expects, a banner below
  the header says how much, with «Reanalizar» and «Cerrar»; it is asked when the Explorer opens,
  when the window comes back and when the drives change. States: docs/design-hifi/03.82–03.88.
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
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import CircleHelp from '@lucide/svelte/icons/circle-help';
	import MagicBroom from '#lib/icons/MagicBroom.svelte';
	import Copy from '@lucide/svelte/icons/copy';
	import Folder from '@lucide/svelte/icons/folder';
	import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';
	import MessageSquareOff from '@lucide/svelte/icons/message-square-off';
	import MessageSquareText from '@lucide/svelte/icons/message-square-text';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Lock from '@lucide/svelte/icons/lock';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import Rows3 from '@lucide/svelte/icons/rows-3';
	import Settings from '@lucide/svelte/icons/settings';
	import Shield from '@lucide/svelte/icons/shield';
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import SquareCheck from '@lucide/svelte/icons/square-check';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import X from '@lucide/svelte/icons/x';
	import {
		Badge,
		Banner,
		Breadcrumbs,
		Button,
		CartBar,
		ContextMenu,
		DeletePathList,
		DeleteResult,
		Dialog,
		FolderRow,
		Icon,
		IconButton,
		Legend,
		Notice,
		ProgressBar,
		RadioGroup,
		Splitter,
		ViewToggle,
		Toast,
		UnreadableList,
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
	import {
		afterUndo,
		canUndo,
		confirmBytes,
		rejectionText,
		resultRows,
		resultSummary,
		summarizedRows,
		undoFailureNotice,
		undoRejectionNotice
	} from '#lib/explore/deletion.ts';
	import { listKey } from '#lib/explore/list-keys.ts';
	import { driftNotice, rescanErrorNotice, rescanNotice } from '#lib/explore/rescan.ts';
	import {
		forgetShare,
		layout as panelLayoutOf,
		savedShare,
		saveShare,
		shareOf
	} from '#lib/explore/panel-width.ts';
	import {
		blockTarget,
		panel as panelOf,
		rowCard,
		rowTarget,
		type MenuTarget,
		type PanelRow
	} from '#lib/explore/panel.ts';
	import { DEPTH, Explorer, sameSelection, TREEMAP_DEPTH } from '#lib/explore/state.svelte.ts';
	import {
		afterEmpty,
		canEmpty,
		emptyPartialNotice,
		emptyRejectionNotice,
		emptyRows,
		trashShown
	} from '#lib/explore/trash.ts';
	import {
		blockLabel,
		blockName,
		crumbs,
		headerMeta,
		legendItems,
		nodePath,
		selectionCard
	} from '#lib/explore/texts.ts';
	import { isWindowsPath, truncateMiddle } from '#lib/format/path.ts';
	import { formatCount } from '#lib/format/number.ts';
	import { formatBytes } from '#lib/format/size.ts';
	import { i18n } from '#lib/i18n/index.svelte.ts';
	import { settingsDialog } from '#lib/settings/state.svelte.ts';
	import { currentBackendKind, getBackend, type NodeId } from '#lib/ipc/index.ts';
	import { initialMapView, saveMapView, type MapView } from '#lib/explore/map-view.ts';
	import { initialTooltips, saveTooltips } from '#lib/explore/map-tooltips.ts';
	import { launchSearch } from '#lib/ipc/mock.ts';
	import type {
		ActionError,
		AiReportRef,
		AiSettings,
		Backend,
		PermissionStatus,
		RelaunchError,
		UnreadableList as UnreadableFolders,
		View
	} from '#lib/ipc/types.ts';
	import { displayPath } from '#lib/scan/paths.ts';
	import {
		claudeConfirmRows,
		confirmRows,
		selectedClaudeOf,
		selectedOf
	} from '#lib/suggest/suggest.ts';
	import Suggestions from './Suggestions.svelte';
	import AiReportDialog from './AiReportDialog.svelte';
	import { aiAgo } from '#lib/ai/report.ts';
	import { skippedNotice } from '#lib/scan/texts.ts';
	import {
		unreadableListGroups,
		unreadableNotices,
		type PermissionAction
	} from '#lib/scan/unreadable.ts';
	import Icicle from '#lib/viz/icicle/Icicle.svelte';
	import Treemap from '#lib/viz/treemap/Treemap.svelte';

	const t = $derived(i18n.t);
	const language = $derived(i18n.language);
	const scanId = Number(page.params.scanId);
	/** The Sugerencias screen, a view of this route (add-suggestions-screen, D1). */
	const showSuggestions = $derived(page.url.searchParams.get('view') === 'suggestions');

	let explorer = $state<Explorer>();
	/** Time the page was opened, for «Analizado hace…» (it does not tick while open). */
	const openedAt = Date.now();

	const summary = $derived(explorer?.summary);
	const view = $derived(explorer?.view);
	const drive = $derived(explorer?.drive);
	const rootName = $derived(drive ? driveName(t, drive) : (summary?.rootPath ?? ''));
	const isRoot = $derived(explorer?.isRoot ?? true);

	const meta = $derived(
		summary
			? headerMeta(
					t,
					language,
					summary.files,
					// When the scan ended, saved with it (add-scan-cache): also after reopening it.
					summary.scannedAt > 0 ? openedAt - summary.scannedAt : undefined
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

	/** Most unreadable folders the notices list (add-explorer-scan-notices). */
	const UNREADABLE_LIMIT = 200;
	/** The user's home, to show paths under it as `~/…` on macOS. */
	let home = $state<string | null>(null);
	/** The permissions of the process now (add-permissions-onboarding); `null` until known. */
	let permissions = $state<PermissionStatus | null>(null);
	let noticesOpen = $state(false);
	/** The rescan dialog shows only after a short wait (`motion.reveal.delay`). */
	let rescanShown = $state(false);
	/**
	 * add-ai-folder-explain (D10): the AI settings, the folders of this scan with a saved report
	 * and the folder of the «¿Qué es esto?» dialog.
	 */
	let ai = $state<AiSettings | null>(null);
	let aiReports = $state<AiReportRef[]>([]);
	let aiTarget = $state<{ id: NodeId; name: string; path: string; sizeText: string } | null>(null);
	/** «Cerrar» in the drift banner: hidden until the scan is opened again. */
	let driftClosed = $state(false);
	const drift = $derived(
		driftClosed ? undefined : driftNotice(explorer?.drift, t.explore.drift, language)
	);
	/**
	 * What «Volver a analizar esta carpeta» would scan from the selection card: a folder that is
	 * not the root (nor a large file, nor «Otros ficheros»).
	 */
	const cardRescan = $derived.by(() => {
		const selection = explorer?.selection;
		if (!card || !summary || !selection || !('node' in selection)) return undefined;
		if (card.isFile || selection.node === summary.root) return undefined;
		return { id: selection.node, name: card.name, path: card.path };
	});
	/** The saved report of the selected folder, for the card's line (with the AI on or off). */
	const cardAi = $derived.by(() => {
		const selection = explorer?.selection;
		if (!card || !selection || !('node' in selection) || card.isFile) return undefined;
		const ref = aiReports.find((r) => r.node === selection.node);
		if (!ref) return undefined;
		return {
			target: { id: selection.node, name: card.name, path: card.path, sizeText: card.size },
			createdAt: ref.createdAt
		};
	});
	/** The rescan in progress: what has been counted (there is no total: it may shrink or grow). */
	const rescanProgress = $derived.by(() => {
		const r = explorer?.rescanning;
		if (!r) return undefined;
		const counted = r.progress;
		return {
			title: t.explore.folderRescan.title(r.name),
			path: r.path,
			line: t.explore.folderRescan.progress(
				formatCount(counted?.files ?? 0, language),
				formatBytes(counted?.bytes ?? 0, language)
			)
		};
	});
	/** The unreadable folders, asked for when the notices open and again if the tree changes. */
	let unreadable = $state<UnreadableFolders>();
	let relaunchOpen = $state(false);
	let relaunching = $state(false);
	const unreadableCount = $derived(summary?.unreadable ?? 0);
	const unreadableCounts = $derived(
		summary?.unreadableByReason ?? { restricted: 0, denied: 0, other: 0 }
	);
	const accessText = $derived(
		t.explore.notices.access(unreadableCount, formatCount(unreadableCount, language))
	);
	const scanNotices = $derived(
		unreadableNotices(t, language, os === 'windows', unreadableCounts, permissions, 'explorer')
	);
	const unreadableGroups = $derived(
		unreadable
			? unreadableListGroups(
					t,
					language,
					os === 'windows',
					unreadable.folders,
					unreadableCounts,
					'restricted',
					(path) => displayPath(path, home)
				).map((group) => ({ ...group, id: group.group }))
			: []
	);
	const skipped = $derived(skippedNotice(t, os === 'windows'));
	const space = $derived(drive?.space);
	/** Blocks of the view that are marked or inside a marked folder (striped). */
	const marked = $derived(view && explorer ? markedBlocks(explorer.cart, view) : new Set<number>());
	const markedBytes = $derived(explorer?.markedBytes ?? 0);
	/** «Papelera» or «Papelera de reciclaje», after the scanned drive. */
	const trashName = $derived(t.os.trash[os]);
	/**
	 * «En Papelera»: the whole Trash of the drive when it is known, otherwise what Barrendero moved
	 * to it in this session (RF-DEL-9, add-empty-trash).
	 */
	const trashed = $derived(trashShown(explorer?.trash, summary?.trashedBytes ?? 0));
	/** «Vaciar Papelera…» is offered (add-empty-trash). */
	const emptyOffered = $derived(canEmpty(explorer?.trash));
	/** The dialog to empty the Trash, and what it lists. */
	const empty = $derived(explorer?.empty ?? { step: 'closed' as const });
	const rows = $derived(empty.step === 'closed' ? undefined : emptyRows(empty.info));
	/** «En uso» without what is in the Trash or marked. */
	const usedShown = $derived(space ? Math.max(space.usedBytes - trashed - markedBytes, 0) : 0);
	/** The step of the deletion dialog, and the texts of each step. */
	const deletion = $derived(explorer?.deletion ?? { step: 'closed' as const });
	const d = $derived(t.explore.deletion);
	const dialogTitle = $derived.by(() => {
		switch (deletion.step) {
			case 'confirm': {
				const size = formatBytes(confirmBytes(deletion.items, deletion.rows), language);
				// From Sugerencias: «Borrar 2 sugerencias · 59,6 GB» (add-suggestions-screen).
				if (deletion.rows) {
					const n = deletion.rows.length;
					return t.suggest.confirmTitle(n, formatCount(n, language), size);
				}
				const n = deletion.items.length;
				return d.title(n, formatCount(n, language), size);
			}
			case 'deleting':
				return deletion.mode === 'trash' ? d.deletingTrash(trashName) : d.deletingPermanent;
			case 'result':
				return d.resultTitle;
			case 'rejected':
				return d.rejectedTitle;
			default:
				return '';
		}
	});
	/** Paths of the dialog, cut in the middle so that the size stays visible. */
	const PATH_CHARS = 58;
	const dialogPaths = $derived(
		deletion.step === 'confirm' || deletion.step === 'deleting'
			? deletion.rows
				? // One row per suggestion, with its title and how many folders (add-suggestions-screen).
					deletion.rows.map((r) => ({
						title: r.title,
						path: r.path,
						text: r.text,
						detail: r.detail,
						size: formatBytes(r.bytes, language),
						mark: r.claude ? t.ai.drive.rowLabel : undefined
					}))
				: deletion.items.map((i) => ({
						path: i.path,
						text: truncateMiddle(i.path, PATH_CHARS),
						size: formatBytes(i.bytes, language)
					}))
			: []
	);
	/** The rows of the result; from Sugerencias, what was deleted whole goes in one row. */
	const deleteResultRows = $derived.by(() => {
		if (deletion.step !== 'result') return [];
		const all = resultRows(deletion.report, deletion.items, d, trashName, language);
		return deletion.rows
			? summarizedRows(deletion.report, all, t.suggest.resultRest, language)
			: all;
	});
	/** What the screen reader hears when something is marked or unmarked. */
	let cartAnnouncement = $state('');

	let backend = $state<Backend | undefined>();
	/** The screen, for the menu's coordinates and bounds. */
	let screen: HTMLElement | undefined = $state();
	let screenWidth = $state(0);
	/**
	 * The panel's width (add-resizable-panel): the share of the body the user chose with the
	 * splitter (remembered between launches), or `null` for the automatic width.
	 */
	let bodyWidth = $state(0);
	let panelShare = $state<number | null>(savedShare());
	const panelLayout = $derived(panelLayoutOf(bodyWidth, panelShare));

	function resizePanel(width: number) {
		panelShare = shareOf(width, bodyWidth);
	}

	function commitPanel(width: number) {
		const share = shareOf(width, bodyWidth);
		if (share === null) return;
		panelShare = share;
		saveShare(share);
	}

	function resetPanel() {
		panelShare = null;
		forgetShare();
	}

	/**
	 * The map drawn (add-treemap-view, D9): icicle or treemap, remembered between launches. With
	 * the simulated backend, `?viz=` wins (and is not saved). Switching only changes the component
	 * that draws: the focus, the selection and the cart live in `Explorer`.
	 */
	let mapView = $state<MapView>(initialMapView(launchSearch, currentBackendKind() === 'mock'));

	/**
	 * Whether the blocks of both maps show their tooltip (add-tooltip-toggle, D2): the toggle next to
	 * the selector, remembered like the view; `?tips=` wins with the simulated backend.
	 */
	let tooltips = $state(initialTooltips(launchSearch, currentBackendKind() === 'mock'));

	function toggleTooltips() {
		tooltips = !tooltips;
		saveTooltips(tooltips);
	}

	/** Levels each map asks for: the treemap has room for more than the icicle. */
	const depthOf = (view: MapView) => (view === 'treemap' ? TREEMAP_DEPTH : DEPTH);

	/** The map changes once the view with its levels is there (the icicle never gets 5 levels). */
	async function chooseMapView(next: MapView) {
		saveMapView(next);
		await explorer?.setDepth(depthOf(next));
		mapView = next;
	}

	/*
	 * The natural height of the map (fix-short-window-layout, D1): the body never gets lower, so
	 * that in a short window the page scrolls and «Para borrar» stays below the map. Both maps
	 * stretch to the row (the icicle since adapt-icicle-depth, D3), so the floor is the head, the
	 * foot, the two gaps and their minimum height.
	 */
	let mapHeadHeight = $state(0);
	let mapFootHeight = $state(0);
	const mapMin = $derived(
		`calc(${mapHeadHeight}px + ${mapFootHeight}px + 2 * var(--bz-space-12) + var(--bz-treemap-min-height))`
	);

	/** What the icicle and the treemap get: the same view, selection, texts and callbacks. */
	function mapProps(view: View, rootPath: string) {
		return {
			view,
			selected: explorer?.selected,
			canGoUp: !isRoot,
			label: t.explore.map,
			texts: {
				root: rootName,
				other: t.explore.otherFiles,
				size: (bytes: number) => formatBytes(bytes, language)
			},
			blockLabel: (i: number) =>
				blockLabel(t, language, view.nodes[i], rootName, isRoot, marked.has(i)),
			marked,
			onmark: (i: number) => {
				explorer?.select(i);
				toggleMark(blockMarkTarget(view, i));
			},
			tooltip: (i: number) => ({
				name: blockName(t, view.nodes[i], rootName, isRoot),
				size: formatBytes(view.nodes[i].bytes, language),
				path: nodePath(view, i, rootPath)
			}),
			tooltips,
			announcement: t.explore.showing(focusName),
			onselect: (i: number) => explorer?.select(i),
			onenter: enter,
			onup: () => {
				menu = undefined;
				explorer?.up();
			},
			oncontextmenu: (i: number, x: number, y: number, origin: HTMLElement) => {
				explorer?.select(i);
				openMenu(
					blockTarget(t, language, view, i, { name: rootName, path: rootPath, isRoot }),
					blockMarkTarget(view, i),
					x,
					y,
					origin
				);
			},
			onframe: (ms: number) => recordFrame(ms)
		};
	}
	/** The open context menu: where, on what, and who gets the focus back. */
	let menu = $state<
		| {
				x: number;
				y: number;
				/** The bottom of the window in the screen's coordinates: with a page scroll, the
				    menu stays in what is visible (fix-short-window-layout). */
				bottom: number;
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
		// A folder that is not the root can be scanned again (add-folder-rescan); it deletes nothing.
		if (
			menu &&
			menu.mark.id !== undefined &&
			!menu.mark.isFile &&
			menu.mark.id !== summary?.root &&
			!explorer?.busy
		) {
			items.push({ id: 'rescan', label: t.explore.menu.rescanFolder, icon: RefreshCw });
		}
		// «¿Qué es esto?» (add-ai-folder-explain): any folder with the AI on, also the root and a
		// protected one (asking deletes nothing); never a file or «Otros ficheros».
		if (ai?.enabled && menu && menu.mark.id !== undefined && !menu.mark.isFile) {
			items.push('separator', {
				id: 'ai',
				label: t.ai.menu,
				icon: CircleHelp,
				badge: t.ai.menuBadge,
				// One query at a time: also while the drive is analyzed (add-ai-drive-analysis).
				disabled: aiTarget !== null || !!explorer?.claude.running,
				detail: aiTarget !== null || explorer?.claude.running ? t.ai.busy : undefined
			});
		}
		return items;
	});
	/** Height of the «Para borrar» bar, so that a toast goes above it. */
	let cartHeight = $state(0);
	let notice = $state<{
		variant: 'success' | 'info' | 'error';
		title: string;
		detail?: string;
		/** The detail is a path (monospace). */
		mono?: boolean;
		/** «Deshacer» undoes this deletion (add-undo-delete); the notice stays until closed. */
		undoId?: number;
		/** The notice after moving to the Trash offers «Vaciar Papelera…» and stays until closed. */
		emptyOffer?: boolean;
	}>();
	let noticeBox = $state<HTMLElement>();
	let noticeTimer: ReturnType<typeof setTimeout> | undefined;

	onMount(() => {
		(async () => {
			backend = await getBackend();
			const next = new Explorer(backend, scanId);
			void next.setDepth(depthOf(mapView));
			explorer = next;
			checkPermissions();
			backend
				.appInfo()
				.then((info) => (home = info.homeDir ?? null))
				.catch(() => undefined);
			// The space of the drives, polled by the backend without reading any folder: the drift
			// shows while the window stays in front too (add-folder-rescan).
			backend
				.onDrivesChanged(() => void next.checkDrift())
				.then((stop) => {
					if (unmounted) stop();
					else stopDrives = stop;
				})
				.catch(() => undefined);
			await next.load();
			void next.checkDrift();
			void loadAi();
		})();
		let unmounted = false;
		let stopDrives: (() => void) | undefined;
		// Back from System Settings: the permission may have been granted meanwhile. Back from the
		// terminal: the drive may have changed.
		const recheck = () => {
			if (document.visibilityState !== 'visible') return;
			checkPermissions();
			void explorer?.checkDrift();
		};
		window.addEventListener('focus', recheck);
		document.addEventListener('visibilitychange', recheck);
		return () => {
			unmounted = true;
			stopDrives?.();
			window.removeEventListener('focus', recheck);
			document.removeEventListener('visibilitychange', recheck);
		};
	});

	// The list of the notices: when they open, and again if a deletion changed the tree.
	$effect(() => {
		const generation = summary?.generation;
		if (!noticesOpen || generation === undefined || !backend) return;
		if (unreadable?.generation === generation) return;
		backend
			.getUnreadableFolders(scanId, UNREADABLE_LIMIT)
			.then((list) => (unreadable = list))
			.catch(() => undefined);
	});

	// A deletion took the last unreadable folder: the access goes, and so do the notices.
	$effect(() => {
		if (unreadableCount === 0 && noticesOpen) noticesOpen = false;
	});

	async function checkPermissions() {
		try {
			permissions = await (backend ?? (await getBackend())).checkPermissions();
		} catch {
			// Without an answer the notices offer nothing.
		}
	}

	/** System Settings (macOS) or the confirmation to relaunch as administrator (Windows). */
	async function runPermission(action: PermissionAction) {
		if (action === 'runAsAdmin') {
			relaunchOpen = true;
			return;
		}
		try {
			await (backend ?? (await getBackend())).openPermissionSettings();
		} catch {
			tell({ variant: 'error', title: t.permissions.settingsFailed });
		}
	}

	/** Asks for the UAC prompt; this window closes only if the elevated one starts (RF-PER-2). */
	async function relaunch() {
		relaunching = true;
		try {
			await (backend ?? (await getBackend())).relaunchElevated();
		} catch (error) {
			const code = (error as RelaunchError | undefined)?.code;
			relaunchOpen = false;
			if (code === 'cancelled') tell({ variant: 'info', title: t.permissions.relaunchCancelled });
			else tell({ variant: 'error', title: t.permissions.relaunchFailed });
		} finally {
			relaunching = false;
		}
	}

	// Time from asking for a view to having it, for the same measurement.
	$effect(() => {
		const last = explorer?.lastNavigation;
		if (last) stats()?.navigations.push(last.ms);
	});

	async function back() {
		await explorer?.close();
		goto(resolve('/'));
	}

	let suggestionsScreen: { focusTitle: () => void } | undefined = $state();

	/** «Sugerencias» in the header: the screen, with the focus on its title. */
	async function openSuggestions() {
		menu = undefined;
		await goto(resolve('/explore/[scanId]?view=suggestions', { scanId: String(scanId) }));
		await tick();
		suggestionsScreen?.focusTitle();
	}

	/** «Volver al explorador»: the Explorer as it was, with the focus on «Sugerencias». */
	async function closeSuggestions() {
		await goto(resolve('/explore/[scanId]', { scanId: String(scanId) }));
		await tick();
		screen?.querySelector<HTMLElement>('[data-testid="explore-suggestions"]')?.focus();
	}

	/**
	 * «Revisar y borrar…» in Sugerencias, ⌘⌫ or Supr there: the same confirmation, one row per
	 * selected suggestion (D3). Never deletes.
	 */
	async function reviewSuggested() {
		if (!explorer || menu) return;
		// Claude's selected recommendations go after the rules', each with its mark
		// (add-ai-drive-analysis, D7).
		await explorer.openSuggested((selected, claude) => [
			...confirmRows(selected, t.suggest, language, home),
			...claudeConfirmRows(claude, home)
		]);
	}

	/** The total of every suggestion, for «Sugerencias · 98,3 GB» in the header. */
	const suggestTotal = $derived(explorer?.suggestions.totalBytes);

	/**
	 * «Volver a analizar esta carpeta» (add-folder-rescan): scans only that folder, shows its
	 * dialog after a short wait, and tells how it ended. Nothing is deleted.
	 */
	async function rescanFolder(target: { id: NodeId; name: string; path: string }) {
		if (!explorer || explorer.busy) return;
		const timer = setTimeout(() => (rescanShown = true), tokens.motion.reveal.delay);
		let outcome: Awaited<ReturnType<Explorer['rescan']>>;
		try {
			outcome = await explorer.rescan(target.id, target.name, target.path);
		} finally {
			clearTimeout(timer);
			rescanShown = false;
		}
		if (!outcome) return;
		if ('error' in outcome) {
			const notice = rescanErrorNotice(outcome.error, target.name, t.explore.folderRescan);
			if (notice) tell(notice);
			return;
		}
		tell(rescanNotice(outcome.report, target.name, t.explore.folderRescan, language));
		if (outcome.removed.length > 0) {
			cartAnnouncement = t.explore.folderRescan.unmarked(outcome.removed.length);
		}
		// The space in use may have changed with it.
		void explorer.checkDrift();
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
		menu = {
			x: clientX - rect.left,
			y: clientY - rect.top,
			bottom: window.innerHeight - rect.top,
			target,
			origin,
			mark
		};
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

	function tell(next: {
		variant: 'success' | 'info' | 'error';
		title: string;
		detail?: string;
		mono?: boolean;
		undoId?: number;
		emptyOffer?: boolean;
	}) {
		clearTimeout(noticeTimer);
		notice = next;
		// Errors and a notice with «Deshacer» or «Vaciar Papelera…» stay until closed; a success
		// goes away by itself.
		if (next.variant !== 'error' && next.undoId === undefined && !next.emptyOffer) {
			noticeTimer = setTimeout(() => (notice = undefined), tokens.motion.toast.duration);
		}
	}

	/** The AI settings and the saved reports (again when Settings closes or a report is saved). */
	async function loadAi() {
		if (!backend) return;
		const api = backend;
		ai = await api.getAiSettings().catch(() => null);
		aiReports = await api.listAiReports(scanId).catch(() => []);
	}

	$effect(() => {
		if (!settingsDialog.open) void loadAi();
	});

	async function act(id: string) {
		const target = menu?.target;
		const mark = menu?.mark;
		closeMenu();
		if (id === 'mark') {
			toggleMark(mark);
			return;
		}
		if (id === 'ai') {
			if (target && mark?.id !== undefined) {
				aiTarget = {
					id: mark.id,
					name: target.name,
					path: target.header.path,
					sizeText: target.header.size
				};
			}
			return;
		}
		if (id === 'rescan') {
			if (target && mark?.id !== undefined) {
				void rescanFolder({ id: mark.id, name: target.name, path: target.header.path });
			}
			return;
		}
		if (!target || !backend) return;
		try {
			if (id === 'show') {
				await backend.revealInFileManager(scanId, target.node);
			} else {
				await backend.copyPath(scanId, target.node);
				tell({
					variant: 'success',
					title: t.explore.copied,
					detail: target.header.path,
					mono: true
				});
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

	/**
	 * «Revisar y borrar…», ⌘⌫ or Supr: opens the confirmation, never deletes (add-deletion-dialog).
	 * A mark that is no longer in the scan leaves the cart with a notice.
	 */
	async function review() {
		if (!explorer || menu) return;
		const gone = await explorer.openReview();
		if (gone.length > 0) {
			tell({ variant: 'error', title: d.goneTitle, detail: d.goneText(gone.join(', ')) });
		}
	}

	/** The only place a deletion starts: «Mover a la Papelera» / «Eliminar definitivamente». */
	async function confirmDelete() {
		const report = await explorer?.confirm();
		if (!report) return;
		const freed = formatBytes(report.freedBytes, language);
		const free = explorer?.drive?.space?.availableBytes;
		tell(
			report.mode === 'trash'
				? {
						variant: 'success',
						title: d.toastTrash(trashName, freed),
						detail: d.toastTrashDetail(trashName),
						undoId: canUndo(report) ? (report.undoId ?? undefined) : undefined,
						emptyOffer: true
					}
				: {
						variant: 'success',
						title: d.toastPermanent(freed),
						detail:
							free === undefined ? undefined : d.toastPermanentDetail(formatBytes(free, language))
					}
		);
	}

	/**
	 * «Deshacer» in the notice (add-undo-delete, D6): the only way to undo. The button stays busy
	 * until the backend answers; then the notice says what came back or what stayed in the Trash.
	 */
	async function undo() {
		const undoId = notice?.undoId;
		if (undoId === undefined || !explorer || explorer.undoing) return;
		const result = await explorer.undo(undoId);
		if (!result) return;
		const hadFocus = !!noticeBox?.contains(document.activeElement);
		if ('error' in result) {
			tell({ variant: 'error', ...undoRejectionNotice(result.error, d, trashName) });
		} else if (afterUndo(result.report) === 'done') {
			const size = formatBytes(result.report.restoredBytes, language);
			tell({ variant: 'success', title: d.restored(trashName, size) });
		} else {
			tell({ variant: 'error', ...undoFailureNotice(result.report, d, trashName, language) });
		}
		// The button is gone with the notice it was in: the focus goes to the selection.
		if (hadFocus) {
			await tick();
			focusFallback()?.focus();
		}
	}

	/**
	 * «Vaciar Papelera…» in the drive bar or the notice (add-empty-trash): opens the confirmation
	 * with what is in the Trash now. Nothing is emptied here.
	 */
	async function openEmpty() {
		if (!explorer || menu) return;
		await explorer.openEmpty();
	}

	/** The only place the Trash is emptied: «Vaciar Papelera» in its confirmation. */
	async function confirmEmpty() {
		const result = await explorer?.emptyTrash();
		if (!result) return;
		if ('error' in result) {
			tell({ variant: 'error', ...emptyRejectionNotice(result.error, d, trashName) });
		} else if (afterEmpty(result.report) === 'done') {
			const free = explorer?.drive?.space?.availableBytes;
			tell({
				variant: 'success',
				title: d.emptied(trashName, formatBytes(result.report.freedBytes, language)),
				detail: free === undefined ? undefined : d.emptiedDetail(formatBytes(free, language))
			});
		} else {
			tell({ variant: 'error', ...emptyPartialNotice(result.report, d, trashName, language) });
		}
	}

	/** «Abrir la Papelera» when Barrendero cannot read it: Finder or File Explorer empties it. */
	async function openTrash() {
		const error = await explorer?.openTrash();
		if (error) tell({ variant: 'error', ...emptyRejectionNotice(error, d, trashName) });
	}

	/** Where the focus goes after the dialog if what opened it is gone: the selection. */
	function focusFallback(): HTMLElement | null | undefined {
		if (showSuggestions)
			return screen?.querySelector<HTMLElement>('[data-testid="suggestions"] h1');
		return (
			screen?.querySelector<HTMLElement>('[role="option"][tabindex="0"]') ??
			screen?.querySelector<HTMLElement>('.block[tabindex="0"]')
		);
	}

	/** ⌘⌫ on macOS and Supr on Windows open the confirmation, like «Revisar y borrar…» (D7). */
	function onshortcut(event: KeyboardEvent) {
		if (!explorer || explorer.status !== 'ready') return;
		// In Sugerencias the shortcut reviews the selected suggestions (add-suggestions-screen).
		const pending = showSuggestions
			? selectedOf(explorer.suggestions.list?.items ?? [], explorer.suggestions.selection).length +
				selectedClaudeOf(explorer.claudeRecommendations, explorer.suggestions.selection).length
			: explorer.cart.marks.length;
		if (pending === 0) return;
		if (explorer.busy || menu) return;
		const target = event.target as HTMLElement | null;
		if (target?.closest('input, textarea, [contenteditable="true"]')) return;
		const mac = os === 'macos';
		const hit = mac
			? event.metaKey && event.key === 'Backspace'
			: event.key === 'Delete' && !event.metaKey && !event.ctrlKey && !event.altKey;
		if (!hit) return;
		event.preventDefault();
		void (showSuggestions ? reviewSuggested() : review());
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
		const action = listKey(
			event.key,
			index,
			panel.rows.length,
			row.enter !== undefined,
			event.metaKey
		);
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

<svelte:window onkeydown={onshortcut} />

<main
	class="screen"
	class:scrolls={showSuggestions || panelLayout.mode === 'column'}
	bind:this={screen}
	bind:clientWidth={screenWidth}
>
	{#if !showSuggestions}
		<header class="header">
			<div class="identity">
				<button type="button" class="logo" aria-label={t.common.backToDrives} onclick={back}>
					<Icon icon={MagicBroom} size="22" />
				</button>
				{#if explorer?.status === 'ready' && summary}
					<h1 class="drive" title={rootName}>{rootName}</h1>
					<span class="meta" data-testid="explore-meta">{meta}</span>
					{#if !summary.complete}
						<Badge variant="review">{t.explore.partial}</Badge>
					{/if}
					{#if unreadableCount > 0}
						<Button
							variant="ghost"
							size="dense"
							icon={CircleAlert}
							iconTone="accent"
							aria-label={t.explore.notices.accessLabel(accessText)}
							aria-haspopup="dialog"
							data-testid="explore-notices-access"
							onclick={() => (noticesOpen = true)}
						>
							{accessText}
						</Button>
					{/if}
				{:else if explorer?.status !== 'error'}
					<span class="skeleton-line title" aria-hidden="true"></span>
					<span class="skeleton-line meta-line" aria-hidden="true"></span>
				{/if}
			</div>
			{#if explorer?.status === 'ready'}
				<div class="header-actions">
					<Button
						icon={Sparkles}
						iconTone="accent"
						data-testid="explore-suggestions"
						onclick={openSuggestions}
					>
						{suggestTotal === undefined
							? t.suggest.open
							: t.suggest.openWithTotal(formatBytes(suggestTotal, language))}
					</Button>
					<Button onclick={rescan}>{t.explore.rescan}</Button>
					<IconButton
						icon={Settings}
						label={t.settings.title}
						title={t.settings.title}
						variant="outline"
						size="default"
						aria-haspopup="dialog"
						data-testid="open-settings"
						onclick={() => settingsDialog.show()}
					/>
				</div>
			{/if}
		</header>
		{#if drift && explorer?.status === 'ready'}
			<div class="drift" data-testid="explore-drift" role="status">
				<Banner title={drift.title} icon={CircleAlert}>
					{drift.text}
					{#snippet action()}
						<Button tone="accent" onclick={rescan}>{t.explore.rescan}</Button>
						<Button variant="ghost" onclick={() => (driftClosed = true)}>
							{t.explore.drift.close}
						</Button>
					{/snippet}
				</Banner>
			</div>
		{/if}
	{/if}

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
		{#if showSuggestions}
			<Suggestions
				bind:this={suggestionsScreen}
				{explorer}
				{os}
				{home}
				{trashed}
				onback={closeSuggestions}
				onreview={reviewSuggested}
				onempty={openEmpty}
				onnotices={() => (noticesOpen = true)}
				{ai}
				aiBusy={aiTarget !== null}
				onopensettings={() => settingsDialog.show()}
			/>
		{:else}
			{#if space}
				<section class="panel space" aria-label={t.explore.space} data-testid="explore-space">
					<div class="free">
						<span class="free-size bz-mono">{formatBytes(space.availableBytes, language)}</span>
						<span class="secondary">
							{t.explore.freeOf(formatBytes(space.totalBytes, language))}
						</span>
						{#if markedBytes > 0}
							<span class="free-after" data-testid="free-after">
								{trashed > 0
									? d.freeAfterTrash(
											formatBytes(space.availableBytes + markedBytes + trashed, language),
											trashName
										)
									: t.explore.cart.freeAfter(
											formatBytes(space.availableBytes + markedBytes, language)
										)}
							</span>
						{/if}
					</div>
					<UsageBar
						mode="stacked"
						total={space.totalBytes}
						used={usedShown}
						trash={trashed}
						marked={markedBytes}
						label={trashed > 0
							? d.usageSummary(
									formatBytes(usedShown, language),
									trashName,
									formatBytes(trashed, language),
									formatBytes(markedBytes, language),
									formatBytes(space.availableBytes, language),
									formatBytes(space.totalBytes, language)
								)
							: markedBytes > 0
								? t.explore.cart.usageSummary(
										formatBytes(usedShown, language),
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
					<div class="space-foot">
						<div class="space-legend">
							<span class="key">
								<span class="swatch used" aria-hidden="true"></span>{t.explore.used}
								<span>{formatBytes(usedShown, language)}</span>
							</span>
							<span class="key" data-testid="legend-trash">
								<span class="swatch trash-swatch" aria-hidden="true"></span>{d.inTrash(trashName)}
								<span>{formatBytes(trashed, language)}</span>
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
						{#if emptyOffered}
							<Button
								size="dense"
								icon={Trash2}
								data-testid="empty-trash"
								loading={explorer?.openingEmpty}
								onclick={openEmpty}
							>
								{d.emptyOpen(trashName)}
							</Button>
						{/if}
					</div>
				</section>
			{/if}

			<div
				class="body"
				bind:clientWidth={bodyWidth}
				class:column={panelLayout.mode === 'column'}
				style:--panel-width={`${panelLayout.panel}px`}
				style:--map-min={mapMin}
				data-testid="explore-body"
			>
				<section class="map" aria-label={t.explore.map} data-testid="explore-map">
					<div class="map-head" bind:clientHeight={mapHeadHeight}>
						<Breadcrumbs
							label={t.common.breadcrumbs}
							items={crumbs(view, rootName).map((c) => ({ id: String(c.id), label: c.label }))}
							onselect={(id) => explorer?.focus(Number(id))}
						/>
						<div class="map-tools">
							<ViewToggle
								data-testid="map-view"
								label={t.explore.mapView.label}
								value={mapView}
								options={[
									{ value: 'treemap', label: t.explore.mapView.treemap, icon: LayoutDashboard },
									{ value: 'icicle', label: t.explore.mapView.icicle, icon: Rows3 }
								]}
								onchange={chooseMapView}
							/>
							<IconButton
								variant="track"
								pressed={tooltips}
								icon={tooltips ? MessageSquareText : MessageSquareOff}
								label={t.explore.tooltips.label}
								title={t.explore.tooltips.label}
								data-testid="tooltip-toggle"
								onclick={toggleTooltips}
							/>
						</div>
					</div>
					{#if mapView === 'treemap'}
						<Treemap {...mapProps(view, summary.rootPath)} />
					{:else}
						<Icicle {...mapProps(view, summary.rootPath)} />
					{/if}
					<div class="foot" bind:clientHeight={mapFootHeight}>
						<Legend
							label={t.explore.legend}
							items={legendItems(t)}
							fileLabel={t.explore.fileLegend}
						/>
						<span class="secondary hint">{t.explore.hint}</span>
					</div>
				</section>

				<aside class="side" aria-label={t.explore.selection} data-testid="explore-side">
					{#if panelLayout.mode === 'row'}
						<!-- In the gap between the icicle and the panel (add-resizable-panel). -->
						<div class="splitter-slot">
							<Splitter
								value={panelLayout.panel}
								min={panelLayout.min}
								max={panelLayout.max}
								edge="end"
								label={t.explore.panelWidth}
								onchange={resizePanel}
								oncommit={commitPanel}
								onreset={resetPanel}
							/>
						</div>
					{/if}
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
						{#if cardRescan}
							{@const target = cardRescan}
							<div class="selection-rescan">
								<Button
									variant="ghost"
									size="dense"
									icon={RefreshCw}
									data-testid="selection-rescan"
									onclick={() => rescanFolder(target)}
								>
									{t.explore.menu.rescanFolder}
								</Button>
							</div>
						{/if}
						{#if cardAi}
							{@const saved = cardAi}
							<div class="selection-rescan">
								<Button
									variant="ghost"
									size="dense"
									tone="accent"
									icon={CircleHelp}
									data-testid="selection-ai"
									onclick={() => (aiTarget = saved.target)}
								>
									{t.ai.cardLine(aiAgo(t, Date.now() - saved.createdAt))}
								</Button>
							</div>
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
					actionDisabled={explorer.cart.marks.length === 0 || deletion.step !== 'closed'}
					onaction={review}
					onremove={(id) => unmark(Number(id))}
				/>
			</div>
		{/if}

		<Dialog
			open={deletion.step !== 'closed'}
			title={dialogTitle}
			description={deletion.step === 'confirm'
				? d.description
				: deletion.step === 'deleting'
					? d.deletingHelp
					: undefined}
			icon={deletion.step === 'result' || deletion.step === 'rejected' ? CircleAlert : undefined}
			closeLabel={t.common.close}
			locked={deletion.step === 'deleting'}
			contentKey={deletion.step}
			returnFocus={focusFallback}
			onclose={() => explorer?.closeDeletion()}
		>
			{#if deletion.step === 'confirm'}
				<DeletePathList data-testid="delete-paths" label={d.paths} items={dialogPaths} />
				<RadioGroup
					legend={d.how}
					showLegend
					appearance="card"
					name="delete-mode"
					value={deletion.mode}
					onchange={(mode) => explorer?.setMode(mode)}
					options={[
						{ value: 'trash', label: d.trash(trashName), description: d.trashHelp(trashName) },
						{
							value: 'permanent',
							label: d.permanent,
							description: d.permanentHelp,
							variant: 'danger'
						}
					]}
				/>
			{:else if deletion.step === 'deleting'}
				<div class="deleting" role="status" data-testid="delete-progress">
					<span class="bz-mono">
						{d.progress(
							// The item being deleted: «Borrando 1 de 2…» from the start.
							formatCount(Math.min(deletion.progress.done + 1, deletion.progress.total), language),
							formatCount(deletion.progress.total, language),
							formatBytes(deletion.progress.bytes, language),
							formatBytes(confirmBytes(deletion.items, deletion.rows), language)
						)}
					</span>
					<ProgressBar
						value={(deletion.progress.done / Math.max(deletion.progress.total, 1)) * 100}
						label={d.progressLabel}
					/>
				</div>
				<DeletePathList label={d.paths} items={dialogPaths} dim />
			{:else if deletion.step === 'result'}
				<DeleteResult
					data-testid="delete-result"
					summary={resultSummary(deletion.report, d, trashName, language)}
					label={d.resultTitle}
					rows={deleteResultRows}
				/>
			{:else if deletion.step === 'rejected'}
				<p class="rejected" role="alert" data-testid="delete-rejected">
					{rejectionText(deletion.error, deletion.items, d)}
				</p>
				{#if deletion.error.code === 'failed'}
					<p class="rejected-detail bz-mono">{deletion.error.detail}</p>
				{/if}
			{/if}
			{#snippet actions()}
				{#if deletion.step === 'confirm'}
					<Button onclick={() => explorer?.closeDeletion()}>{d.cancel}</Button>
					<Button
						variant={deletion.mode === 'trash' ? 'primary' : 'danger'}
						onclick={confirmDelete}
					>
						{deletion.mode === 'trash' ? d.trash(trashName) : d.permanent}
					</Button>
				{:else if deletion.step === 'result'}
					{#if deletion.offer.length > 0}
						<Button tone="danger" onclick={() => explorer?.offerPermanent()}>{d.offer}</Button>
					{/if}
					<Button variant="primary" onclick={() => explorer?.closeDeletion()}>{d.close}</Button>
				{:else if deletion.step === 'rejected'}
					{#if deletion.error.code === 'scanNotOpen'}
						<Button onclick={back}>{t.common.backToDrives}</Button>
					{/if}
					<Button variant="primary" onclick={() => explorer?.closeDeletion()}>{d.close}</Button>
				{/if}
			{/snippet}
		</Dialog>

		{#snippet emptyActions()}
			<Button onclick={() => explorer?.closeEmpty()}>{d.cancel}</Button>
			{#if rows?.access}
				<Button variant="danger" onclick={confirmEmpty}>{d.emptyConfirm(trashName)}</Button>
			{:else}
				<Button variant="primary" onclick={openTrash}>{d.openTrash(trashName)}</Button>
			{/if}
		{/snippet}

		<Dialog
			open={empty.step !== 'closed'}
			size="sm"
			icon={rows?.access === false ? Lock : Trash2}
			iconTone={rows?.access === false ? 'accent' : 'danger'}
			title={rows?.access === false
				? d.noAccessTitle(trashName, t.os.fileManager[os])
				: d.emptyTitle(trashName, rootName)}
			description={rows?.access === false
				? d.noAccessText(trashName, t.os.fileManager[os])
				: d.emptyText}
			closeLabel={t.common.close}
			locked={empty.step === 'emptying'}
			contentKey={empty.step}
			returnFocus={focusFallback}
			actions={empty.step === 'confirm' ? emptyActions : undefined}
			onclose={() => explorer?.closeEmpty()}
		>
			{#if empty.step === 'emptying' && rows?.access}
				<p class="emptying" role="status" data-testid="empty-progress">
					<span class="spinner" aria-hidden="true"><Icon icon={LoaderCircle} size="18" /></span>
					<span>{d.emptying(trashName, formatBytes(rows.total, language))}</span>
				</p>
			{:else if rows}
				<dl class="totals" data-testid="empty-totals">
					<dt>{d.emptyMoved}</dt>
					<dd class="bz-mono">{formatBytes(rows.moved, language)}</dd>
					{#if rows.access}
						<dt>{d.emptyAlready(trashName)}</dt>
						<dd class="bz-mono">{formatBytes(rows.already, language)}</dd>
						<dt class="total">{d.emptyTotal}</dt>
						<dd class="total bz-mono accent">{formatBytes(rows.total, language)}</dd>
					{/if}
				</dl>
			{/if}
		</Dialog>

		<AiReportDialog
			{backend}
			{scanId}
			target={aiTarget}
			model={ai?.model ?? 'opus'}
			windows={os === 'windows'}
			onclose={() => (aiTarget = null)}
			ongo={(node) => {
				aiTarget = null;
				void explorer?.focus(node);
			}}
			onsaved={() => void loadAi()}
			onopensettings={() => settingsDialog.show()}
		/>
		<Dialog
			open={rescanShown && rescanProgress !== undefined}
			size="sm"
			title={rescanProgress?.title ?? ''}
			closeLabel={t.common.close}
			onclose={() => explorer?.cancelRescan()}
		>
			{#if rescanProgress}
				<div class="rescan" data-testid="explore-rescan">
					<span class="rescan-path bz-mono" title={rescanProgress.path}>{rescanProgress.path}</span>
					<ProgressBar indeterminate label={t.explore.folderRescan.progressLabel} />
					<span class="rescan-line bz-mono" aria-live="polite">{rescanProgress.line}</span>
					<p class="secondary rescan-text">{t.explore.folderRescan.text}</p>
				</div>
			{/if}
			{#snippet actions()}
				<Button onclick={() => explorer?.cancelRescan()}>
					{t.explore.folderRescan.cancel}
				</Button>
			{/snippet}
		</Dialog>

		<Dialog
			bind:open={noticesOpen}
			size="md"
			title={t.explore.notices.title}
			description={t.explore.notices.intro}
			closeLabel={t.common.close}
			onclose={() => (noticesOpen = false)}
		>
			<div class="scan-notices" data-testid="explore-notices">
				{#each scanNotices as item (item.group)}
					{#if item.action}
						{@const action = item.action}
						<Notice data-testid={`explore-notice-${item.group}`} title={item.title}>
							{item.text}
							{#snippet extra()}
								<Button tone="accent" size="dense" onclick={() => runPermission(action)}>
									{action === 'openSettings'
										? t.permissions.openSettings
										: t.permissions.runAsAdmin}
								</Button>
							{/snippet}
						</Notice>
					{:else}
						<Notice data-testid={`explore-notice-${item.group}`} title={item.title}>
							{item.text}
						</Notice>
					{/if}
				{/each}
				<UnreadableList
					data-testid="explore-unreadable"
					label={t.scan.unreadableListLabel}
					groups={unreadableGroups}
				/>
				<Notice variant="info" title={skipped.title}>{skipped.text}</Notice>
			</div>
			{#snippet actions()}
				<Button variant="primary" onclick={() => (noticesOpen = false)}>{t.common.close}</Button>
			{/snippet}
		</Dialog>

		<Dialog
			bind:open={relaunchOpen}
			size="sm"
			icon={Shield}
			iconTone="accent"
			title={t.permissions.relaunchTitle}
			description={t.explore.notices.relaunchText}
			closeLabel={t.common.close}
			locked={relaunching}
			onclose={() => (relaunchOpen = false)}
		>
			{#snippet actions()}
				<Button disabled={relaunching} onclick={() => (relaunchOpen = false)}>
					{t.permissions.cancel}
				</Button>
				<Button variant="primary" loading={relaunching} onclick={relaunch}>
					{t.permissions.relaunchConfirm}
				</Button>
			{/snippet}
		</Dialog>

		{#if menu}
			<ContextMenu
				data-testid="context-menu"
				x={menu.x}
				y={menu.y}
				bounds={{ width: screenWidth, height: menu.bottom }}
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
		bind:this={noticeBox}
		aria-live="polite"
		style:bottom={cartHeight && !showSuggestions
			? `calc(${cartHeight}px + var(--bz-space-40) + var(--bz-space-12))`
			: undefined}
	>
		{#if notice}
			<Toast variant={notice.variant} title={notice.title}>
				{#if notice.detail}<span class:bz-mono={notice.mono}>
						{notice.detail}
					</span>{/if}
				{#snippet actions()}
					{#if notice?.undoId !== undefined}
						<Button tone="inverse" size="dense" loading={explorer?.undoing} onclick={undo}>
							{d.undo}
						</Button>
					{/if}
					{#if notice?.emptyOffer && emptyOffered}
						<Button
							variant="primary"
							tone="inverse"
							size="dense"
							loading={explorer?.openingEmpty}
							onclick={openEmpty}
						>
							{d.emptyOpen(trashName)}
						</Button>
					{/if}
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
	 * scroll. Only a window too low for the map scrolls: the body never gets lower than the map
	 * (`--map-min`), so the content goes past the screen and «Para borrar» stays below it
	 * (fix-short-window-layout).
	 */
	.screen {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-20);
		box-sizing: border-box;
		height: 100dvh;
		padding: var(--bz-space-24) var(--bz-space-32) 0;
	}

	/* The bottom margin is the last item instead of padding, so that it also counts when the content
	   goes past the screen and the page scrolls (fix-short-window-layout): the gap before it plus
	   its height are the 40 px of before. */
	.screen::after {
		content: '';
		flex: none;
		height: calc(var(--bz-space-40) - var(--bz-space-20));
	}

	/* Sugerencias is a page that scrolls (add-suggestions-screen), and so is the Explorer with the
	   panel below the map (fix-short-window-layout). */
	.screen.scrolls {
		height: auto;
		min-height: 100dvh;
	}

	.header-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--bz-space-10);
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

	.scan-notices {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-18);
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

	.swatch.trash-swatch {
		background: repeating-linear-gradient(
			135deg,
			var(--bz-usage-trash) 0 var(--bz-space-2),
			var(--bz-usage-trash-stripe) var(--bz-space-2) var(--bz-space-4)
		);
	}

	.space-foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--bz-space-8) var(--bz-space-20);
		/*
		 * Room for «Vaciar Papelera…» even when it is not offered, so the screen does not jump when
		 * the Trash gets something, and the button keeps the panel's gap from the usage bar.
		 */
		min-height: var(--bz-target-dense);
	}

	.totals {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: var(--bz-space-8) var(--bz-space-16);
		margin: 0;
		padding: var(--bz-space-14) var(--bz-space-16);
		border-radius: var(--bz-radius-10);
		background: var(--bz-bg-code);
		font-size: var(--bz-type-size-14);
	}

	.totals dt {
		color: var(--bz-text-body);
	}

	.totals dd {
		margin: 0;
	}

	.totals .total {
		padding-top: var(--bz-space-8);
		border-top: var(--bz-stroke-1) solid var(--bz-border);
		font-weight: var(--bz-type-weight-semibold);
		color: var(--bz-text-primary);
	}

	.totals .accent {
		color: var(--bz-accent);
	}

	.emptying {
		display: flex;
		align-items: center;
		gap: var(--bz-space-12);
		margin: 0;
		padding: var(--bz-space-14) var(--bz-space-16);
		border-radius: var(--bz-radius-10);
		background: var(--bz-bg-code);
		font-size: var(--bz-type-size-14);
		color: var(--bz-text-body);
	}

	.spinner {
		display: flex;
		color: var(--bz-accent);
	}

	.spinner :global(svg) {
		animation: spin var(--bz-motion-spin-duration) linear infinite;
	}

	@media (prefers-reduced-motion: reduce) {
		.spinner :global(svg) {
			animation: none;
		}
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}

	.deleting {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-10);
		font-size: var(--bz-type-size-14);
		color: var(--bz-text-body);
	}

	.rejected {
		margin: 0;
		font-size: var(--bz-type-size-14);
		line-height: var(--bz-type-line-height-snug);
		color: var(--bz-text-secondary);
	}

	.rejected-detail {
		margin: 0;
		font-size: var(--bz-type-size-12);
		color: var(--bz-text-body);
		overflow-wrap: anywhere;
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
		min-height: var(--map-min, 0);
	}

	/* With the panel below the map, the screen grows with both and the page scrolls; the panel is
	   never taller than the window, so that its list keeps scrolling inside (fix-short-window-layout). */
	.body.column .side {
		max-height: 100dvh;
	}

	.map {
		display: flex;
		flex: 999 1 var(--bz-explorer-map-min);
		flex-direction: column;
		gap: var(--bz-space-12);
		min-width: 0;
	}

	.map :global(nav) {
		min-height: var(--bz-target-min);
	}

	/* The breadcrumbs and the Treemap / Icicle selector (add-treemap-view): the path wraps to
	   more lines before it pushes the selector, which does not shrink. Since add-tooltip-toggle
	   (D4), the selector and the tooltip toggle go together, 8 px apart. */
	.map-head {
		display: flex;
		align-items: flex-start;
		gap: var(--bz-space-16);
	}

	.map-tools {
		display: flex;
		flex: none;
		gap: var(--bz-space-8);
	}

	.map-head :global(nav) {
		flex: 1 1 auto;
		min-width: 0;
	}

	/* The map fills the height of the body's row: the treemap since add-treemap-view (D8), the
	   icicle since adapt-icicle-depth (D3). */
	.map {
		align-self: stretch;
	}

	.foot {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--bz-space-10) var(--bz-space-24);
		font-size: var(--bz-type-size-13);
	}

	/*
	 * The panel's width comes from `panel-width.ts` (add-resizable-panel); the icicle takes the rest.
	 * When both do not fit, the panel wraps below the icicle and grows to the full width.
	 */
	.side {
		position: relative;
		display: flex;
		flex: 1 1 var(--panel-width, var(--bz-explorer-panel-min));
		flex-direction: column;
		gap: var(--bz-space-14);
		min-width: 0;
		max-height: 100%;
	}

	/* The splitter fills the gap on the left of the panel. */
	.splitter-slot {
		position: absolute;
		z-index: 1;
		top: 0;
		right: 100%;
		bottom: 0;
		width: var(--bz-space-20);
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

	/* The ghost button sits on the card's edge, like the canvas (03.83). */
	.selection-rescan {
		margin-inline-start: calc(-1 * var(--bz-space-10));
	}

	.rescan {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-10);
		min-width: 0;
	}

	.rescan-path {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--bz-type-size-12);
		color: var(--bz-text-secondary);
	}

	.rescan-line {
		font-size: var(--bz-type-size-14);
		color: var(--bz-text-body);
	}

	.rescan-text {
		margin: 0;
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
