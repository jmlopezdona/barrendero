<!--
  Components section of the design system catalog (add-base-components, D8). Mirrors the
  «Componentes» part of docs/design-hifi/05-sistema-de-diseno.png with every variant and state.
  Actions are written to a visible log so the e2e tests can check what each component reports.
-->
<script lang="ts">
	import ArrowUp from '@lucide/svelte/icons/arrow-up';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import CircleHelp from '@lucide/svelte/icons/circle-help';
	import Copy from '@lucide/svelte/icons/copy';
	import Folder from '@lucide/svelte/icons/folder';
	import SquareCheck from '@lucide/svelte/icons/square-check';
	import HardDrive from '@lucide/svelte/icons/hard-drive';
	import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';
	import Lock from '@lucide/svelte/icons/lock';
	import MessageSquareOff from '@lucide/svelte/icons/message-square-off';
	import MessageSquareText from '@lucide/svelte/icons/message-square-text';
	import Rows3 from '@lucide/svelte/icons/rows-3';
	import Settings from '@lucide/svelte/icons/settings';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import X from '@lucide/svelte/icons/x';
	import {
		Badge,
		Banner,
		Breadcrumbs,
		Button,
		Card,
		Checkbox,
		Chip,
		ContextMenu,
		Dialog,
		DriveCard,
		FolderRow,
		CartBar,
		DeletePathList,
		UnreadableList,
		DeleteResult,
		IconButton,
		Legend,
		Notice,
		AiRecommendation,
		PathBox,
		ProgressBar,
		RadioGroup,
		SizeRow,
		Skeleton,
		SelectionSummary,
		Splitter,
		StatTile,
		SuggestionCard,
		Toast,
		Tooltip,
		UsageBar,
		ViewToggle
	} from '#lib/components/index.ts';
	import { truncateMiddle } from '#lib/format/path.ts';

	let log = $state<string[]>([]);
	function record(entry: string) {
		log = [...log.slice(-4), entry];
	}

	let normal = $state(false);
	let marked = $state(true);
	let mixed = $state(true);
	let mode = $state<'trash' | 'permanent'>('trash');
	let language = $state<'system' | 'es' | 'en'>('system');
	// Before / after deleting 110 GB, to see the resize animation (motion.resize).
	const GB = 1e9;
	let deleted = $state(false);
	let progress = $state(62);
	let confirmOpen = $state(false);
	let emptyOpen = $state(false);
	let noAccessOpen = $state(false);
	let deleteMode = $state<'trash' | 'permanent'>('trash');
	// DeletePathList and DeleteResult (add-deletion-dialog): two paths, long paths, seventeen; the
	// three states of a result and an item with many errors.
	const twoPaths = [
		{ path: '/Users/jomalopez/Library/Developer', size: '78,7 GB' },
		{ path: '/Users/jomalopez/Library/Caches', size: '29,4 GB' }
	];
	const longPaths = [
		{
			path: '/Users/jomalopez/Library/Developer/CoreSimulator/Devices/4F1C2B7E-93A0-4D5C-8E61-0B2F7A9C1D34/data/Containers/Data/Application',
			text: truncateMiddle(
				'/Users/jomalopez/Library/Developer/CoreSimulator/Devices/4F1C2B7E-93A0-4D5C-8E61-0B2F7A9C1D34/data/Containers/Data/Application',
				52
			),
			size: '12,4 GB'
		},
		{
			path: 'C:\\Users\\jomalopez\\AppData\\Local\\Temp',
			size: '9,8 GB'
		}
	];
	const manyPaths = Array.from({ length: 17 }, (_, i) => ({
		path: `/Users/jomalopez/Development/work/proyecto-${String(i + 1).padStart(2, '0')}/node_modules`,
		size: `${((17 - i) * 1.3).toFixed(1).replace('.', ',')} GB`
	}));
	// DeletePathList with one row per suggestion (add-suggestions-screen).
	const groupedPaths = [
		{ title: 'Xcode DerivedData', path: '~/Library/Developer/DerivedData', size: '41,2 GB' },
		{ title: 'node_modules', path: '~/Development', detail: '23 carpetas', size: '18,4 GB' },
		{
			title: 'Cachés de usuario',
			path: '~/Library/Caches',
			detail: '312 elementos',
			size: '29,4 GB'
		}
	];
	// DeletePathList with a row of Claude (add-ai-drive-analysis).
	const claudePaths = [
		{ title: 'Xcode DerivedData', path: '~/Library/Developer/DerivedData', size: '41,2 GB' },
		{
			title: 'Instaladores',
			path: '~/Downloads/Instaladores',
			size: '12,0 GB',
			mark: 'Sugerencia de Claude'
		}
	];
	// SuggestionCard with `source="claude"` (add-ai-drive-analysis).
	let installersOn = $state(true);
	let dockerOn = $state(false);
	const longClaude =
		'C:\\Users\\jomalopez\\AppData\\Local\\Packages\\Microsoft.WindowsTerminal_8wekyb3d8bbwe\\LocalState\\DiagOutputDir';
	// SuggestionCard and SelectionSummary (add-suggestions-screen).
	let derivedOn = $state(true);
	let archives = $state(false);
	// With what the rule left out, and without a checkbox (add-suggestion-exclusions).
	let cachesOn = $state(true);
	const longSuggestion =
		'C:\\Users\\jomalopez\\AppData\\Local\\Packages\\Microsoft.WindowsTerminal_8wekyb3d8bbwe\\LocalCache\\Temp';
	const resultRows = [
		{
			id: 1,
			status: 'partial' as const,
			statusLabel: 'Borrado en parte',
			name: 'Una sola carpeta',
			size: '10,0 GB',
			detail: 'Se borró en parte: liberados 8,0 GB, quedan 2,0 GB.',
			errors: [
				{
					path: '/Volumes/Casos extremos/Una sola carpeta/bloqueado',
					reason: 'En uso por otra app'
				}
			]
		},
		{
			id: 2,
			status: 'failed' as const,
			statusLabel: 'No borrado',
			name: 'Sin permiso',
			size: '1,5 GB',
			detail: 'No se borró. Sin permiso. Sigue en «Para borrar».',
			errors: []
		},
		{
			id: 3,
			status: 'deleted' as const,
			statusLabel: 'Borrado',
			name: 'Boda de Begoña e Íñigo',
			size: '7,9 GB',
			detail: 'Se eliminó definitivamente.',
			errors: []
		}
	];
	const manyErrors = [
		{
			id: 1,
			status: 'partial' as const,
			statusLabel: 'Borrado en parte',
			name: 'DerivedData',
			size: '41,2 GB',
			detail: 'Se borró en parte: liberados 38,0 GB, quedan 3,2 GB.',
			errors: Array.from({ length: 4 }, (_, i) => ({
				path: `/Users/jomalopez/Library/Developer/Xcode/DerivedData/App-${i + 1}/Index.noindex/DataStore/v5/units`,
				reason: 'En uso por otra app'
			})),
			more: 'y 136 más'
		},
		{
			id: 2,
			status: 'failed' as const,
			statusLabel: 'No borrado',
			name: 'Docker.raw',
			size: '22,6 GB',
			detail: 'No se borró. Error del sistema. Sigue en «Para borrar».',
			systemDetail: 'Operation not permitted (os error 1)',
			errors: []
		}
	];

	// Locked dialog and a dialog whose opener goes away (add-deletion-dialog).
	let lockedOpen = $state(false);
	let goneOpen = $state(false);
	let openerGone = $state(false);
	let fallback: HTMLButtonElement | undefined = $state();
	const cart = [
		{ path: '~/Library/Developer/Xcode/DerivedData', size: '41,2 GB' },
		{ path: '~/Library/Caches', size: '29,4 GB' },
		{ path: '~/Movies/entrevista-completa.mov', size: '12,1 GB' }
	];
	// Legend and Tooltip (add-icicle-explorer): the kinds of the explorer and two tooltips, one in
	// the open and one mirrored next to the right edge of its box.
	const kinds = [
		{ color: 'kind.sys', label: 'Sistema' },
		{ color: 'kind.docs', label: 'Documentos' },
		{ color: 'kind.cache', label: 'Cachés' },
		{ color: 'kind.dev', label: 'Desarrollo' },
		{ color: 'kind.media', label: 'Multimedia' },
		{ color: 'kind.apps', label: 'Aplicaciones' }
	];
	// FolderRow and ContextMenu (add-folder-panel): the rows of «Dentro de Macintosh HD» and the
	// menu in its two looks (all entries, and only what 1.5 has).
	let selectedRow = $state('Applications');
	// Checkboxes of the rows (add-deletion-cart): Caches starts marked, DerivedData is inside a
	// marked folder.
	let markedRows = $state(['Caches']);
	const toggleRow = (name: string) => {
		markedRows = markedRows.includes(name)
			? markedRows.filter((n) => n !== name)
			: [...markedRows, name];
		record(`mark ${name}`);
	};
	const fullMenu = [
		{
			id: 'mark',
			label: 'Marcar para borrar',
			icon: SquareCheck,
			shortcut: 'Espacio',
			disabled: true,
			detail: 'Protegida: no se puede borrar'
		},
		{ id: 'show', label: 'Mostrar en Finder', icon: Folder },
		{ id: 'copy', label: 'Copiar ruta', icon: Copy, shortcut: '⌥⌘C' },
		'separator' as const,
		{ id: 'explain', label: '¿Qué es esto?', icon: CircleHelp, badge: 'IA' }
	];
	const panelMenu = [
		{ id: 'show', label: 'Mostrar en Finder', icon: Folder },
		{ id: 'copy', label: 'Copiar ruta', icon: Copy }
	];
	const derived = {
		name: 'DerivedData',
		size: '41,2 GB',
		path: '/Users/jomalopez/Library/Developer/Xcode/DerivedData'
	};
	let menuBoxWidth = $state(0);
	let menuBoxHeight = $state(0);
	let menuOpen = $state(false);
	let tipBoxWidth = $state(0);
	let tipBoxHeight = $state(0);
	// CartBar (add-deletion-cart): two marks, and seventeen with long names.
	let cartTwo = $state([
		{ id: 'dev', label: 'Developer', detail: '78,7 GB', removeLabel: 'Quitar Developer' },
		{ id: 'containers', label: 'Containers', detail: '38,1 GB', removeLabel: 'Quitar Containers' }
	]);
	const manyNames = [
		'Logs',
		'Pods',
		'Docker',
		'Google',
		'Slack',
		'monorepo-api',
		'mobile-app',
		'datasets',
		'ml-experiments',
		'web-portfolio',
		'archivo-2022',
		'utils',
		'Grabaciones',
		'Instaladores',
		'Comprimidos',
		'Carpeta con un nombre larguísimo para comprobar que nada se desborda en la interfaz',
		'Photos Library'
	];
	let cartMany = $state(
		manyNames.map((name, i) => ({
			id: name,
			label: name,
			detail: `${(30 - i * 1.5).toFixed(1).replace('.', ',')} GB`,
			removeLabel: `Quitar ${name}`
		}))
	);
	const cartMore = (hidden: number) => ({
		label: `+${hidden}`,
		ariaLabel: hidden === 1 ? 'Ver la restante' : `Ver las ${hidden} restantes`
	});
	let chips = $state([
		{ label: 'Caches', detail: '29,4 GB' },
		{ label: 'DerivedData', detail: '41,2 GB' }
	]);

	// UnreadableList (add-explorer-scan-notices): two reasons with «Y N más.», and one alone.
	const unreadableTwo = [
		{
			id: 'restricted',
			title: '193 carpetas protegidas por macOS',
			items: ['Mail', 'Messages', 'Safari', 'Containers/com.apple.Safari'].map((name) => ({
				path: `/Users/jomalopez/Library/${name}`,
				label: `~/Library/${name}`
			})),
			more: 'Y 189 más.'
		},
		{
			id: 'rest',
			title: '21 carpetas sin permiso de lectura',
			items: ['/Users/invitado', '/private/var/root', '/private/var/db/sudo'].map((path) => ({
				path,
				label: path
			})),
			more: 'Y 18 más.'
		}
	];
	// Splitter (add-resizable-panel): the zone on the right is the one it resizes; Home or a
	// double click goes back to the «automatic» 240 px.
	const SPLIT_AUTO = 240;
	let splitWidth = $state(SPLIT_AUTO);
	let splitCommits = $state(0);
	let splitResets = $state(0);
	// ViewToggle (add-treemap-view): the Explorer's Treemap / Icicle selector, with the treemap first
	// and chosen, as the Explorer opens without a preference (make-treemap-default-view).
	let mapView = $state<'icicle' | 'treemap'>('treemap');
	// Two-state IconButton in a track (add-tooltip-toggle): the Explorer's tooltip toggle.
	let tips = $state(true);
	const mapViews = [
		{ value: 'treemap' as const, label: 'Treemap', icon: LayoutDashboard },
		{ value: 'icicle' as const, label: 'Icicle', icon: Rows3 }
	];

	const unreadableOne = [
		{
			id: 'rest',
			title: '12 carpetas sin permiso de lectura',
			items: ['C:\\System Volume Information', 'C:\\Windows\\CSC', 'C:\\Users\\Default User'].map(
				(path) => ({ path, label: path })
			),
			more: null
		}
	];
</script>

<section aria-labelledby="components" class="components">
	<h2 id="components" class="bz-type-overline secondary">Componentes</h2>

	<div class="grid">
		<article class="card" data-testid="buttons">
			<h3>Button</h3>
			<div class="row">
				<Button variant="primary" onclick={() => record('Primario')}>Primario</Button>
				<Button variant="secondary" onclick={() => record('Secundario')}>Secundario</Button>
				<Button variant="ghost" onclick={() => record('Ghost')}>Ghost</Button>
				<Button variant="ghost" tone="accent" onclick={() => record('Ghost accent')}>
					Ghost accent
				</Button>
			</div>
			<div class="row">
				<Button variant="danger" onclick={() => record('Peligro')}>Peligro</Button>
				<Button variant="primary" disabled onclick={() => record('Deshabilitado')}>
					Deshabilitado
				</Button>
				<Button variant="primary" loading onclick={() => record('Cargando')}>Cargando</Button>
			</div>
			<div class="row" data-testid="icon-buttons">
				<Button
					variant="ghost"
					size="dense"
					icon={ArrowUp}
					aria-label="Subir a Users"
					title="Users"
					onclick={() => record('Subir a Users')}
				>
					Users
				</Button>
				<span class="narrow" data-testid="icon-button-long">
					<Button
						variant="ghost"
						size="dense"
						icon={ArrowUp}
						aria-label="Subir a Carpeta con un nombre larguísimo"
						title="Carpeta con un nombre larguísimo"
						onclick={() => record('Subir a Carpeta con un nombre larguísimo')}
					>
						Carpeta con un nombre larguísimo para comprobar que nada se desborda
					</Button>
				</span>
				<span class="note">Button · ghost denso con icono (y recortado)</span>
			</div>
			<div class="row" data-testid="icon-button-accent-row">
				<Button
					variant="ghost"
					size="dense"
					icon={CircleAlert}
					iconTone="accent"
					data-testid="icon-button-accent"
					aria-label="214 carpetas sin acceso. Ver avisos del análisis"
					onclick={() => record('214 carpetas sin acceso')}
				>
					214 carpetas sin acceso
				</Button>
				<span class="note">
					Button · ghost denso con el icono en acento (avisos del análisis, 3.3b)
				</span>
			</div>
			<div class="row">
				<IconButton
					icon={ChevronRight}
					label="Abrir carpeta"
					variant="outline"
					onclick={() => record('Abrir carpeta')}
				/>
				<IconButton icon={X} label="Cerrar" onclick={() => record('Cerrar')} />
				<span class="note">IconButton · outline / ghost · siempre con aria-label</span>
			</div>
			<div class="row">
				<IconButton
					icon={Settings}
					label="Ajustes"
					variant="outline"
					size="default"
					data-testid="icon-button-default"
					onclick={() => record('Ajustes')}
				/>
				<span class="note">
					IconButton · size="default": 44 px con icono de 20 px (engranaje de Ajustes, 3.5)
				</span>
			</div>
			<div class="row">
				<IconButton
					icon={tips ? MessageSquareText : MessageSquareOff}
					label="Detalles al pasar el puntero"
					title="Detalles al pasar el puntero"
					variant="track"
					pressed={tips}
					data-testid="icon-button-pressed"
					onclick={() => {
						tips = !tips;
						record(`Detalles: ${tips ? 'sí' : 'no'}`);
					}}
				/>
				<IconButton
					icon={MessageSquareOff}
					label="Detalles al pasar el puntero (sin pulsar)"
					variant="track"
					pressed={false}
					data-testid="icon-button-unpressed"
					onclick={() => record('Sin pulsar')}
				/>
				<span class="note">
					IconButton · variant="track" de dos estados (pressed): en una pista como la del
					ViewToggle; pulsado en bg.raised (interruptor del tooltip, 4.2i)
				</span>
			</div>
		</article>

		<article class="card" data-testid="selection">
			<h3>Checkbox · Radio · Badge · Chip</h3>
			<div class="row">
				<Checkbox label="Normal" bind:checked={normal} />
				<Checkbox label="Marcado" bind:checked={marked} />
				<Checkbox label="Mixto" bind:indeterminate={mixed} />
				<Checkbox label="Bloqueado" disabled />
			</div>
			<RadioGroup
				legend="Modo de borrado"
				name="catalog-mode"
				bind:value={mode}
				options={[
					{ value: 'trash', label: 'Papelera' },
					{ value: 'permanent', label: 'Definitivo', variant: 'danger' }
				]}
				onchange={(value) => record(`Modo: ${value}`)}
			/>
			<RadioGroup
				legend="Idioma"
				showLegend
				name="catalog-language"
				orientation="vertical"
				bind:value={language}
				options={[
					{ value: 'system', label: 'Igual que el sistema (Español)' },
					{ value: 'es', label: 'Español', lang: 'es' },
					{ value: 'en', label: 'English', lang: 'en' }
				]}
				onchange={(value) => record(`Idioma: ${value}`)}
			/>
			<div class="row badges">
				<Badge variant="safe">Seguro</Badge>
				<Badge variant="review">Revisar</Badge>
				<Badge icon={Lock}>Protegida</Badge>
				<Badge>Fichero</Badge>
				<Badge size="small">IA</Badge>
			</div>
			<div class="row badges">
				{#each chips as chip (chip.label)}
					<Chip
						label={chip.label}
						removeLabel={`Quitar ${chip.label}`}
						detail={chip.detail}
						onremove={() => {
							chips = chips.filter((c) => c !== chip);
							record(`Quitado: ${chip.label}`);
						}}
					/>
				{/each}
			</div>
		</article>

		<article class="card" data-testid="bars">
			<h3>UsageBar</h3>
			<div class="stack">
				<span class="note">Simple · unidad</span>
				<UsageBar total={100} used={64} label="64 % usado" />
			</div>
			<div class="stack">
				<span class="note">Aviso · más de 85 % usado</span>
				<UsageBar total={100} used={91} label="91 % usado" />
			</div>
			<div class="stack">
				<span class="note">Apilada · en uso / en Papelera / marcado / libre</span>
				<UsageBar
					mode="stacked"
					total={1000 * GB}
					used={(deleted ? 470 : 580) * GB}
					trash={(deleted ? 200 : 90) * GB}
					marked={(deleted ? 0 : 110) * GB}
					label={deleted
						? '470 GB usados, 200 GB en la Papelera, 330 GB libres'
						: '580 GB usados, 90 GB en la Papelera, 110 GB marcados, 220 GB libres'}
				/>
			</div>
			<div class="stack">
				<span class="note">ProgressBar · análisis</span>
				<ProgressBar value={progress} label="Progreso del análisis" />
			</div>
			<div class="stack">
				<span class="note">ProgressBar · detenida (cancelando)</span>
				<ProgressBar value={62} label="Análisis detenido" paused />
				<span class="note">ProgressBar · indeterminada (volver a analizar una carpeta)</span>
				<ProgressBar label="Avance del análisis de una carpeta" indeterminate />
			</div>
			<div class="row">
				<Button size="dense" onclick={() => (deleted = !deleted)}>
					{deleted ? 'Restaurar' : 'Mover marcadas a la Papelera'}
				</Button>
				<Button size="dense" onclick={() => (progress = progress >= 100 ? 0 : progress + 19)}>
					Avanzar
				</Button>
			</div>
		</article>

		<article class="card wide" data-testid="notices">
			<h3>Banner · Breadcrumbs · StatTile · Card</h3>
			<Banner title="Concede «Acceso total al disco» a Barrendero">
				Sin este permiso macOS oculta parte de ~/Library, Mail y Mensajes.
				{#snippet action()}
					<Button tone="accent" onclick={() => record('Abrir Ajustes del Sistema')}>
						Abrir Ajustes del Sistema
					</Button>
				{/snippet}
			</Banner>
			<Banner variant="info" title="Análisis de hace 3 días">
				Los tamaños pueden haber cambiado desde entonces.
			</Banner>
			<div class="row wide-row">
				<Breadcrumbs
					label="Ejemplo de ruta"
					items={[
						{ id: 'root', label: 'Macintosh HD' },
						{ id: 'users', label: 'Users' },
						{ id: 'library', label: 'Library' }
					]}
					onselect={(id) => record(`Ruta: ${id}`)}
				/>
				<StatTile label="Ficheros" value="1.284.311" />
				<Card variant="accent">
					<span class="bz-type-label">Card · accent</span>
				</Card>
			</div>
		</article>

		<article class="card wide" data-testid="toasts">
			<h3>Toast</h3>
			<div class="row toasts">
				<Toast title="Movido a la Papelera: 108 GB">
					Seguirá ocupando espacio hasta que vacíes la Papelera.
					{#snippet actions()}
						<Button size="dense" tone="inverse" onclick={() => record('Deshacer')}>Deshacer</Button>
						<Button
							size="dense"
							variant="primary"
							tone="inverse"
							onclick={() => record('Vaciar Papelera…')}
						>
							Vaciar Papelera…
						</Button>
					{/snippet}
				</Toast>
				<Toast title="Papelera vaciada: 115 GB liberados">Ahora tienes 327 GB libres.</Toast>
				<Toast variant="info" icon={HardDrive} title="Se ha desconectado «Samsung T7»">
					Ya no aparece en la lista de unidades.
				</Toast>
				<Toast variant="error" title="Borrado parcial: 2 elementos no se pudieron borrar">
					Se liberaron 96 GB de 108 GB. Hay ficheros en uso.
					{#snippet actions()}
						<Button size="dense" tone="danger" onclick={() => record('Ver detalles')}>
							Ver detalles
						</Button>
					{/snippet}
				</Toast>
			</div>
		</article>

		<article class="card" data-testid="dialogs">
			<h3>Dialog</h3>
			<p class="note">
				Velo, foco atrapado, Esc cierra y devuelve el foco. Un clic en el velo no lo cierra.
			</p>
			<div class="row">
				<Button variant="primary" onclick={() => (confirmOpen = true)}>Confirmar borrado</Button>
				<Button onclick={() => (emptyOpen = true)}>Vaciar Papelera…</Button>
				<Button onclick={() => (noAccessOpen = true)}>Vaciar sin acceso</Button>
				<Button onclick={() => (lockedOpen = true)}>Bloqueado (borrando)</Button>
				{#if !openerGone}
					<Button
						onclick={() => {
							openerGone = true;
							goneOpen = true;
						}}
					>
						Abrir y desaparecer
					</Button>
				{/if}
				<button type="button" class="fallback" bind:this={fallback}>Foco alternativo</button>
			</div>
		</article>
		<article class="card wide" data-testid="scan-parts">
			<h3>PathBox · SizeRow · Notice</h3>
			<div class="stack">
				<span class="note">PathBox · corta y recortada por el centro</span>
				<PathBox data-testid="path-short" path="/Users/jomalopez/Library" />
				<PathBox
					data-testid="path-cut"
					label="Leyendo"
					path="/Users/jomalopez/Library/Developer/CoreSimulator/Devices/4F1C2B7E-93A0-4D5C-8E61-0B2F7A9C1D34/data/Containers"
					text="/Users/jomalopez/Library/Developer/CoreSimulator/Devices/4F1C…/data/Containers"
				/>
			</div>
			<div class="stack size-rows">
				<span class="note">SizeRow · llena, a media longitud y etiqueta larga</span>
				<SizeRow
					data-testid="size-full"
					label="~/Library/Developer"
					fullLabel="/Users/jomalopez/Library/Developer"
					size="78,7 GB"
					fraction={1}
				/>
				<SizeRow
					data-testid="size-half"
					label="~/Library/Application Support"
					size="45,0 GB"
					fraction={deleted ? 0.2 : 0.57}
				/>
				<SizeRow
					data-testid="size-long"
					label="~/Development/personal/ml-experiments/checkpoints/modelo-de-prueba-con-un-nombre-muy-largo"
					size="29,9 GB"
					fraction={0.38}
				/>
			</div>
			<div class="row notices-list">
				<Notice
					data-testid="notice-warning"
					title="37 carpetas sin permiso de lectura"
					actionLabel="Ver lista"
					onaction={() => record('Ver lista')}
				>
					Su tamaño no se cuenta. Suelen ser cachés del sistema protegidas por SIP.
				</Notice>
				<Notice
					data-testid="notice-extra"
					title="193 carpetas protegidas por macOS"
					actionLabel="Ver lista"
					onaction={() => record('Ver lista (protegidas)')}
				>
					Su tamaño no se cuenta. Muchas se pueden leer si concedes «Acceso total al disco» a
					Barrendero.
					{#snippet extra()}
						<Button tone="accent" size="dense" onclick={() => record('Abrir Ajustes del Sistema')}>
							Abrir Ajustes del Sistema
						</Button>
					{/snippet}
				</Notice>
				<Notice data-testid="notice-info" variant="info" title="Se omiten otros volúmenes">
					/Volumes y los firmlinks de APFS no se recorren dos veces.
				</Notice>
			</div>
		</article>
		<article class="card wide" data-testid="explorer-parts">
			<h3>Legend · Tooltip</h3>
			<div class="stack">
				<span class="note">Legend · con y sin el elemento de fichero</span>
				<Legend
					data-testid="legend-file"
					label="Leyenda"
					items={kinds}
					fileLabel="Fichero ≥ 1 GB"
				/>
				<Legend data-testid="legend-plain" label="Leyenda sin ficheros" items={kinds.slice(0, 3)} />
			</div>
			<div
				class="tip-box"
				data-testid="tip-box"
				bind:clientWidth={tipBoxWidth}
				bind:clientHeight={tipBoxHeight}
			>
				<span class="note">Tooltip · a la derecha del puntero y reflejado junto al borde</span>
				<Tooltip
					data-testid="tip-open"
					name="private"
					size="31,7 GB"
					path="/private"
					anchor={{ left: 0, top: 24, right: 120, bottom: 40 }}
					pointer={{ x: 40, y: 32 }}
					bounds={{ width: tipBoxWidth, height: tipBoxHeight }}
				/>
				<Tooltip
					data-testid="tip-edge"
					name="entrevista-completa.mov"
					size="12,1 GB"
					path="/Users/jomalopez/Downloads/Entrevistas/2024/Proyecto con un nombre largo/entrevista-completa.mov"
					anchor={{ left: tipBoxWidth - 60, top: 24, right: tipBoxWidth, bottom: 100 }}
					pointer={{ x: tipBoxWidth - 20, y: 60 }}
					bounds={{ width: tipBoxWidth, height: tipBoxHeight }}
				/>
			</div>
		</article>
		<article class="card wide" data-testid="panel-parts">
			<h3>FolderRow · ContextMenu</h3>
			<span class="note">
				FolderRow · carpeta, seleccionada, de fichero, atenuada, protegida, fichero protegido,
				carpeta vacía, nombre largo protegido, marcada y dentro de una marcada; clic: entra en las
				carpetas con algo dentro; la casilla marca sin entrar
			</span>
			<ul class="rows" role="listbox" aria-label="Contenido de Macintosh HD" data-testid="rows">
				{#each [{ name: 'Users', size: '530 GB', fraction: 0.68, color: 'kind.docs', open: true }, { name: 'Applications', size: '98,1 GB', fraction: 0.13, color: 'kind.apps', open: true }, { name: 'entrevista-completa.mov', size: '12,1 GB', fraction: 0.04, color: 'kind.media', file: true }, { name: 'Otros ficheros', size: '9,3 GB', fraction: 0.03, color: 'kind.cache', dim: true }, { name: 'System', size: '63,8 GB', fraction: 0.08, color: 'kind.sys', open: true, locked: true }, { name: 'Vacía', size: '0 GB', fraction: 0, color: 'kind.docs' }, { name: 'pagefile.sys', size: '16,0 GB', fraction: 0.02, color: 'kind.sys', file: true, locked: true }, { name: 'Carpeta con un nombre larguísimo para comprobar que nada se desborda en la interfaz', size: '30,0 GB', fraction: 0.46, color: 'kind.docs', open: true, locked: true }, { name: 'Caches', size: '29,4 GB', fraction: 0.15, color: 'kind.cache', open: true }, { name: 'DerivedData', size: '41,2 GB', fraction: 0.2, color: 'kind.dev', open: true, inherited: true }] as row (row.name)}
					{@const marked = row.inherited || markedRows.includes(row.name)}
					<FolderRow
						data-testid={`row-${row.name.split(' ')[0]}`}
						color={row.color}
						name={row.name}
						size={row.size}
						fraction={row.fraction}
						label={`${row.file ? 'Fichero ' : ''}${row.name}, ${row.size}${row.locked ? (row.file ? ', protegido' : ', protegida') : ''}${marked ? ', marcada' : ''}`}
						icon={row.file ? 'file' : row.dim ? undefined : 'folder'}
						openable={row.open}
						dim={row.dim}
						selected={selectedRow === row.name}
						tabindex={selectedRow === row.name ? 0 : -1}
						lockLabel={row.locked ? 'Protegida' : undefined}
						{marked}
						mark={row.dim
							? undefined
							: {
									checked: marked,
									disabled: row.locked || row.inherited,
									label: `Marcar ${row.name} para borrar`,
									ontoggle: () => toggleRow(row.name)
								}}
						onselect={() => {
							selectedRow = row.name;
							record(`select ${row.name}`);
						}}
						onopen={() => record(`open ${row.name}`)}
						oncontextmenu={(event) => {
							event.preventDefault();
							record(`menu ${row.name}`);
						}}
					/>
				{/each}
			</ul>
			<div
				class="menu-box"
				data-testid="menu-box"
				bind:clientWidth={menuBoxWidth}
				bind:clientHeight={menuBoxHeight}
			>
				<span class="note">ContextMenu · completo, el de 1.5 y reflejado junto a la esquina</span>
				<ContextMenu
					data-testid="menu-full"
					x={8}
					y={32}
					bounds={{ width: menuBoxWidth, height: menuBoxHeight }}
					header={derived}
					items={fullMenu}
					label="Acciones de DerivedData"
					autofocus={false}
					onselect={(id) => record(`menu ${id}`)}
					onclose={() => {}}
				/>
				<ContextMenu
					data-testid="menu-edge"
					x={menuBoxWidth - 30}
					y={menuBoxHeight - 30}
					bounds={{ width: menuBoxWidth, height: menuBoxHeight }}
					items={panelMenu}
					label="Acciones de Caches"
					autofocus={false}
					onselect={(id) => record(`menu ${id}`)}
					onclose={() => {}}
				/>
				<Button data-testid="menu-open" variant="secondary" onclick={() => (menuOpen = true)}>
					Abrir menú
				</Button>
				{#if menuOpen}
					<ContextMenu
						data-testid="menu-live"
						x={menuBoxWidth / 2 - 145}
						y={120}
						bounds={{ width: menuBoxWidth, height: menuBoxHeight }}
						header={derived}
						items={fullMenu}
						label="Acciones de DerivedData"
						onselect={(id) => {
							record(`menu ${id}`);
							menuOpen = false;
						}}
						onclose={() => {
							record('menu close');
							menuOpen = false;
						}}
					/>
				{/if}
			</div>
		</article>
		<article class="card wide" data-testid="delete-lists">
			<h3>DeletePathList · DeleteResult</h3>
			<span class="note">
				DeletePathList · dos rutas; rutas largas recortadas por el centro (completas en el título y
				para el lector); diecisiete, con scroll (2.3b); una fila por sugerencia con título y detalle
				(4.1b)
			</span>
			<div class="delete-grid">
				<DeletePathList
					data-testid="paths-two"
					label="Elementos que se van a borrar"
					items={twoPaths}
				/>
				<DeletePathList data-testid="paths-long" label="Rutas largas" items={longPaths} />
				<DeletePathList data-testid="paths-many" label="Diecisiete rutas" items={manyPaths} />
				<DeletePathList
					data-testid="paths-grouped"
					label="Una fila por sugerencia"
					items={groupedPaths}
				/>
			</div>
			<span class="note">DeleteResult · tres estados; muchos errores y un mensaje del sistema</span>
			<div class="delete-grid">
				<DeleteResult
					data-testid="result-three"
					summary="Se han liberado 15,9 GB. 1 elemento se borró en parte y 1 elemento no se borró."
					label="Resultado del borrado"
					rows={resultRows}
				/>
				<DeleteResult
					data-testid="result-many"
					summary="Se han liberado 38,0 GB. 1 elemento se borró en parte y 1 elemento no se borró."
					label="Resultado con muchos errores"
					rows={manyErrors}
				/>
			</div>
		</article>
		<article class="card wide" data-testid="unreadable-lists">
			<h3>UnreadableList</h3>
			<span class="note">
				UnreadableList · dos motivos con su título y «Y N más.»; uno solo, sin título (el del
				diálogo lo nombra); con scroll y foco de teclado (3.3b)
			</span>
			<div class="delete-grid">
				<UnreadableList
					data-testid="unreadable-two"
					label="Carpetas sin permiso de lectura"
					groups={unreadableTwo}
				/>
				<UnreadableList
					data-testid="unreadable-one"
					label="12 carpetas sin permiso de lectura"
					groups={unreadableOne}
				/>
			</div>
		</article>
		<article class="card wide" data-testid="splitters">
			<h3>Splitter</h3>
			<span class="note">
				Splitter · invisible en reposo; línea accent con el puntero encima, arrastrando o con el
				foco. ←/→ 16 px, Mayús 64 px, Fin al máximo, Inicio o doble clic al automático (3.3c)
			</span>
			<div class="split-demo">
				<div class="split-zone">Icicle</div>
				<div class="split-gap">
					<Splitter
						value={splitWidth}
						min={160}
						max={360}
						label="Ancho del panel"
						onchange={(v) => (splitWidth = v)}
						oncommit={() => splitCommits++}
						onreset={() => {
							splitWidth = SPLIT_AUTO;
							splitResets++;
						}}
					/>
				</div>
				<div class="split-zone" style:width={`${splitWidth}px`} data-testid="split-panel">
					<span data-testid="split-value">{splitWidth} px</span>
					<span class="note" data-testid="split-events">
						{splitCommits} guardados · {splitResets} vueltas al automático
					</span>
				</div>
			</div>
		</article>
		<article class="card" data-testid="view-toggles">
			<h3>ViewToggle</h3>
			<span class="note">
				ViewToggle · grupo de opciones con icono; la elegida en bg.raised. ←/→ eligen y mueven el
				foco, Inicio y Fin; un solo punto de Tab (4.2)
			</span>
			<ViewToggle
				label="Vista del mapa"
				options={mapViews}
				value={mapView}
				onchange={(v) => {
					mapView = v;
					record(`Vista: ${v}`);
				}}
			/>
			<span class="note" data-testid="view-toggle-value">Vista elegida: {mapView}</span>
		</article>
		<article class="card wide" data-testid="cart-bars">
			<h3>CartBar</h3>
			<span class="note">
				CartBar · vacía (ayuda, mismo alto); dos marcadas; diecisiete con nombres largos: una línea
				y «+N», que la despliega; «Revisar y borrar…» deshabilitado (2.2)
			</span>
			<CartBar
				data-testid="cart-none"
				title="Para borrar"
				total="0 B"
				items={[]}
				listLabel="Marcadas para borrar"
				more={cartMore}
				lessLabel="Ver menos"
				empty="Marca carpetas o ficheros grandes (casilla, clic derecho o Espacio) para ver cuánto espacio recuperarías antes de borrar nada."
				actionLabel="Revisar y borrar…"
				actionDisabled
				onremove={() => {}}
			/>
			<CartBar
				data-testid="cart-two"
				title="Para borrar"
				total={cartTwo.length ? '117 GB' : '0 GB'}
				items={cartTwo}
				listLabel="Marcadas para borrar"
				more={cartMore}
				lessLabel="Ver menos"
				empty="Marca carpetas o ficheros grandes (casilla, clic derecho o Espacio) para ver cuánto espacio recuperarías antes de borrar nada."
				actionLabel="Revisar y borrar…"
				actionDisabled
				onremove={(id) => {
					cartTwo = cartTwo.filter((item) => item.id !== id);
					record(`remove ${id}`);
				}}
			/>
			<CartBar
				data-testid="cart-many"
				title="Para borrar"
				total="333 GB"
				items={cartMany}
				listLabel="Marcadas para borrar"
				more={cartMore}
				lessLabel="Ver menos"
				empty="Marca carpetas o ficheros grandes (casilla, clic derecho o Espacio) para ver cuánto espacio recuperarías antes de borrar nada."
				actionLabel="Revisar y borrar…"
				onremove={(id) => {
					cartMany = cartMany.filter((item) => item.id !== id);
					record(`remove ${id}`);
				}}
				onaction={() => record('review')}
			/>
		</article>
		<article class="card wide" data-testid="drive-cards">
			<h3>DriveCard · Skeleton</h3>
			<div class="drive-grid">
				<DriveCard
					data-testid="drive-unanalysed"
					name="Samsung T7"
					subtitle="SSD externo · exFAT"
					status="Sin analizar"
					usage={{ total: 1000.2 * GB, used: 640.5 * GB }}
					percent="64 %"
					usedOfTotal="641 GB / 1,0 TB"
					freeLabel="360 GB libres"
					barLabel="64 % usado: 641 GB de 1,0 TB, 360 GB libres"
				>
					{#snippet actions()}
						<Button
							variant="primary"
							aria-label="Analizar Samsung T7"
							onclick={() => record('Analizar Samsung T7')}
						>
							Analizar
						</Button>
					{/snippet}
				</DriveCard>
				<DriveCard
					data-testid="drive-analysed"
					name="Macintosh HD"
					subtitle="SSD interno · APFS"
					status="Analizado hace 2 días"
					usage={{ total: 994.7 * GB, used: 782.3 * GB }}
					percent="79 %"
					usedOfTotal="782 GB / 995 GB"
					freeLabel="212 GB libres"
					barLabel="79 % usado: 782 GB de 995 GB, 212 GB libres"
				>
					{#snippet actions()}
						<Button variant="primary" onclick={() => record('Analizar Macintosh HD')}>
							Analizar
						</Button>
						<Button onclick={() => record('Ver último análisis')}>Ver último análisis</Button>
					{/snippet}
				</DriveCard>
				<DriveCard
					data-testid="drive-warning"
					name="Windows (C:)"
					subtitle="SSD interno · NTFS"
					status="Sin analizar"
					usage={{ total: 476.3 * GB, used: 431.8 * GB }}
					percent="91 %"
					usedOfTotal="432 GB / 476 GB"
					freeLabel="44,5 GB libres"
					barLabel="91 % usado: 432 GB de 476 GB, 44,5 GB libres"
					warning
				>
					{#snippet actions()}
						<Button variant="primary" onclick={() => record('Analizar Windows (C:)')}>
							Analizar
						</Button>
					{/snippet}
				</DriveCard>
				<DriveCard
					data-testid="drive-unresponsive"
					name="Backups"
					subtitle="Unidad de red · SMB"
					status="Sin analizar"
					unresponsiveText="No responde"
					noSpaceText="Sin datos de espacio"
				>
					{#snippet actions()}
						<Button variant="primary" disabled>Analizar</Button>
					{/snippet}
				</DriveCard>
				<DriveCard
					data-testid="drive-long-name"
					name="Copia de seguridad del proyecto de fotografía de 2024 (disco grande)"
					subtitle="Disco duro externo · APFS"
					status="Sin analizar"
					usage={{ total: 4000 * GB, used: 3700 * GB }}
					percent="93 %"
					usedOfTotal="3,7 TB / 4,0 TB"
					freeLabel="300 GB libres"
					barLabel="93 % usado: 3,7 TB de 4,0 TB, 300 GB libres"
					warning
				/>
				<Skeleton data-testid="skeleton-card" />
			</div>
			<div class="skeleton-rows" data-testid="skeleton-rows">
				<Skeleton variant="row" />
				<Skeleton variant="row" />
			</div>
		</article>
		<article class="card wide" data-testid="ai-recommendations">
			<h3>AiRecommendation</h3>
			<span class="note">
				Recomendaciones de Claude (4.4a): segura con acción, protegida (solo «Revisar» y el
				candado), sin acción y carpeta larga recortada por el centro. Sin casilla: la IA nunca
				marca. La carpeta lleva a ella en el Explorador
			</span>
			<ul class="ai-list">
				<AiRecommendation
					path="~/Library/Developer/DerivedData"
					sizeText="41,2 GB"
					actionLabel="Vaciar su contenido"
					safety="safe"
					safetyLabel="Seguro"
					reason="Caché de compilación de Xcode. Se regenera en el siguiente build, que tardará algo más."
					goToLabel="Ir a esta carpeta en el Explorador"
					ongo={() => record('Ir a ~/Library/Developer/DerivedData')}
				/>
				<AiRecommendation
					path="~/Downloads"
					sizeText="48,3 GB"
					actionLabel={null}
					safety="review"
					safetyLabel="Revisar"
					protectedLabel="Protegida"
					reason="Instaladores y comprimidos que probablemente ya no necesitas. Revisa antes de borrar."
					goToLabel="Ir a esta carpeta en el Explorador"
					ongo={() => record('Ir a ~/Downloads')}
				/>
				<AiRecommendation
					path="~/Movies/Final Cut Library"
					sizeText="71,4 GB"
					actionLabel={null}
					safety="review"
					safetyLabel="Revisar"
					reason="Biblioteca de Final Cut Pro. Los ficheros de render y de proxy se pueden borrar desde Final Cut."
					goToLabel="Ir a esta carpeta en el Explorador"
					ongo={() => record('Ir a ~/Movies/Final Cut Library')}
				/>
				<AiRecommendation
					path={longSuggestion}
					pathText={truncateMiddle(longSuggestion, 48)}
					sizeText="9,8 GB"
					actionLabel="Mover a otro disco"
					safety="review"
					safetyLabel="Revisar"
					reason="Caché de un paquete de Windows Terminal."
					goToLabel="Ir a esta carpeta en el Explorador"
					ongo={() => record('Ir a la carpeta larga')}
				/>
			</ul>
		</article>
		<article class="card wide" data-testid="suggestion-parts">
			<h3>SuggestionCard · SelectionSummary</h3>
			<span class="note">
				SuggestionCard · segura seleccionada, para revisar sin seleccionar, carpeta larga recortada
				por el centro, sin explicación y su esqueleto de carga (4.1b); con lo que la regla dejó
				fuera con y sin enlace, y sin casilla (4.1c)
			</span>
			<div class="suggestion-grid">
				<div class="suggestion-list">
					<SuggestionCard
						data-testid="suggestion-safe"
						title="Xcode DerivedData"
						safety="safe"
						badge="Seguro"
						path="~/Library/Developer/DerivedData"
						explanation="Xcode la vuelve a generar en la siguiente compilación."
						size="41,2 GB"
						checked={derivedOn}
						onchange={(checked) => {
							derivedOn = checked;
							record(`Xcode DerivedData: ${checked ? 'seleccionada' : 'sin seleccionar'}`);
						}}
					/>
					<SuggestionCard
						data-testid="suggestion-review"
						title="Archivos de Xcode"
						safety="review"
						badge="Revisar"
						path="~/Library/Developer/Archives"
						explanation="Versiones archivadas para publicar en el App Store. Consérvalas si aún depuras esas versiones."
						size="3,2 GB"
						checked={archives}
						onchange={(checked) => {
							archives = checked;
							record(`Archivos de Xcode: ${checked ? 'seleccionada' : 'sin seleccionar'}`);
						}}
					/>
					<SuggestionCard
						data-testid="suggestion-long"
						title="Ficheros temporales"
						safety="safe"
						badge="Seguro"
						path={longSuggestion}
						pathText={truncateMiddle(longSuggestion, 48)}
						size="9,8 GB"
						checked={false}
						onchange={() => record('Ficheros temporales')}
					/>
					<Skeleton variant="suggestion" data-testid="skeleton-suggestion" />
				</div>
				<div class="suggestion-list">
					<SelectionSummary
						data-testid="summary-some"
						label="Resumen con selección"
						heading="Seleccionado"
						total="116 GB"
						detail="5 de 8 sugerencias · hasta 328 GB libres al borrarlas"
						secondary={[
							{ label: 'Solo las seguras', onclick: () => record('Solo las seguras') },
							{ label: 'Ninguna', onclick: () => record('Ninguna') }
						]}
						primary={{ label: 'Revisar y borrar…', onclick: () => record('Revisar y borrar…') }}
						note="Las sugerencias usan el último análisis. Al borrar, el explorador actualiza los tamaños sin volver a analizar."
					/>
					<SelectionSummary
						data-testid="summary-none"
						label="Resumen sin selección"
						heading="Seleccionado"
						total="0 B"
						detail="0 de 8 sugerencias · marca las que quieras borrar"
						empty
						secondary={[
							{ label: 'Solo las seguras', onclick: () => record('Solo las seguras') },
							{ label: 'Ninguna', onclick: () => record('Ninguna') }
						]}
						primary={{
							label: 'Revisar y borrar…',
							disabled: true,
							onclick: () => record('Revisar y borrar… (deshabilitado)')
						}}
					/>
					<SelectionSummary
						data-testid="summary-busy"
						label="Resumen ocupado"
						heading="Seleccionado"
						total="0 B"
						detail="Buscando sugerencias…"
						busy
						secondary={[
							{ label: 'Solo las seguras', onclick: () => record('Solo las seguras') },
							{ label: 'Ninguna', onclick: () => record('Ninguna') }
						]}
						primary={{ label: 'Revisar y borrar…', onclick: () => record('Revisar y borrar…') }}
					/>
				</div>
			</div>
			<div class="suggestion-list suggestion-excluded">
				<SuggestionCard
					data-testid="suggestion-excluded"
					title="Cachés de usuario"
					safety="safe"
					badge="Seguro"
					path="~/Library/Caches"
					explanation="Las apps las vuelven a crear cuando las necesitan."
					size="29,4 GB"
					checked={cachesOn}
					onchange={(checked) => {
						cachesOn = checked;
						record(`Cachés de usuario: ${checked ? 'seleccionada' : 'sin seleccionar'}`);
					}}
					excluded="Sin contar 12 carpetas sin permiso"
					actionLabel="Ver los avisos del análisis"
					onaction={() => record('Ver los avisos del análisis')}
				/>
				<SuggestionCard
					data-testid="suggestion-excluded-protected"
					title="Ficheros temporales"
					safety="safe"
					badge="Seguro"
					path="C:\Users\jomalopez\AppData\Local\Temp"
					size="9,8 GB"
					checked={false}
					onchange={() => record('Ficheros temporales (protegidas)')}
					excluded="Sin contar 1 carpeta protegida · 2,1 GB"
				/>
				<SuggestionCard
					data-testid="suggestion-blocked"
					title="Registros de usuario"
					safety="safe"
					badge="Seguro"
					path="~/Library/Logs"
					explanation="Registros de las apps; solo sirven para diagnosticar problemas pasados."
					size="0 B"
					checked={false}
					onchange={() => record('Registros de usuario (no debería)')}
					blocked
					excluded="No se ha podido leer: 1 carpeta sin permiso"
					actionLabel="Ver los avisos del análisis"
					onaction={() => record('Ver los avisos del análisis (sin casilla)')}
				/>
			</div>
		</article>
		<article class="card wide" data-testid="suggestion-claude-parts">
			<h3>SuggestionCard de Claude · SelectionSummary</h3>
			<span class="note">
				SuggestionCard de Claude (4.4b) · seleccionada a mano con su acción, «Revisar» sin acción,
				protegida con candado y consejo de «Mover» sin casilla, ruta larga de Windows · y el resumen
				con «Incluye 1 sugerencia de Claude»
			</span>
			<div class="suggestion-grid">
				<div class="suggestion-list">
					<SuggestionCard
						data-testid="suggestion-claude"
						source="claude"
						title="Instaladores"
						safety="review"
						badge="Revisar"
						path="~/Downloads/Instaladores"
						verb="Borrar"
						explanation="Instaladores .dmg y .pkg de apps que ya están en Aplicaciones. Si alguno no lo está, guárdalo antes."
						size="12,0 GB"
						checked={installersOn}
						onchange={(checked) => {
							installersOn = checked;
							record(`Instaladores: ${checked ? 'seleccionada' : 'sin seleccionar'}`);
						}}
					/>
					<SuggestionCard
						data-testid="suggestion-claude-review"
						source="claude"
						title="Docker"
						safety="review"
						badge="Revisar"
						path="~/Library/Application Support/Docker"
						explanation="Imagen de disco de Docker Desktop. Libera espacio con «docker system prune» o desde Docker Desktop."
						size="22,6 GB"
						checked={dockerOn}
						onchange={(checked) => {
							dockerOn = checked;
							record(`Docker: ${checked ? 'seleccionada' : 'sin seleccionar'}`);
						}}
					/>
					<SuggestionCard
						data-testid="suggestion-claude-protected"
						source="claude"
						title="private"
						safety="review"
						badge="Revisar"
						path="/private"
						verb="Protegida: no se puede borrar"
						explanation="Temporales y cachés del sistema de cada usuario. macOS los limpia solo al reiniciar."
						size="31,7 GB"
						checked={false}
						onchange={() => record('private (no debería)')}
						blocked
						locked
					/>
					<SuggestionCard
						data-testid="suggestion-claude-move"
						source="claude"
						title="archivo-2022"
						safety="review"
						badge="Revisar"
						path="~/Development/personal/archivo-2022"
						verb="Mover a otro disco"
						explanation="Proyectos que no se tocan desde 2022: muévelos a un disco externo."
						size="11,3 GB"
						checked={false}
						onchange={() => record('archivo-2022 (no debería)')}
						blocked
					/>
					<SuggestionCard
						data-testid="suggestion-claude-long"
						source="claude"
						title="DiagOutputDir"
						safety="safe"
						badge="Seguro"
						path={longClaude}
						pathText={truncateMiddle(longClaude, 48)}
						verb="Vaciar su contenido"
						explanation="Registros de diagnóstico de Windows Terminal."
						size="1,4 GB"
						checked={false}
						onchange={() => record('DiagOutputDir')}
					/>
				</div>
				<div class="suggestion-list">
					<SelectionSummary
						data-testid="summary-claude"
						label="Resumen con una de Claude"
						heading="Seleccionado"
						total="107 GB"
						detail="5 de 7 sugerencias · hasta 326 GB libres al borrarlas y vaciar la Papelera"
						extra="Incluye 1 sugerencia de Claude"
						secondary={[
							{ label: 'Solo las seguras', onclick: () => record('Solo las seguras') },
							{ label: 'Ninguna', onclick: () => record('Ninguna') }
						]}
						primary={{ label: 'Revisar y borrar…', onclick: () => record('Revisar y borrar…') }}
					/>
					<DeletePathList
						data-testid="paths-claude"
						label="Con una sugerencia de Claude"
						items={claudePaths}
					/>
				</div>
			</div>
		</article>
	</div>

	<Dialog
		bind:open={confirmOpen}
		title="Borrar 3 elementos · 82,7 GB"
		description="Revisa la lista antes de confirmar."
		closeLabel="Cerrar"
		onclose={() => record('Diálogo cancelado')}
	>
		<ul class="paths">
			{#each cart as item (item.path)}
				<li>
					<span class="path bz-mono">{item.path}</span><span class="bz-mono">{item.size}</span>
				</li>
			{/each}
		</ul>
		<RadioGroup
			legend="Cómo borrar"
			showLegend
			appearance="card"
			name="catalog-delete-mode"
			bind:value={deleteMode}
			options={[
				{
					value: 'trash',
					label: 'Mover a la Papelera',
					description: 'Se puede deshacer. Sigue ocupando espacio hasta que vacíes la Papelera.'
				},
				{
					value: 'permanent',
					label: 'Eliminar definitivamente',
					description: 'Libera el espacio al momento. No se puede deshacer.',
					variant: 'danger'
				}
			]}
		/>
		{#snippet actions()}
			<Button onclick={() => (confirmOpen = false)}>Cancelar</Button>
			<Button
				variant={deleteMode === 'trash' ? 'primary' : 'danger'}
				onclick={() => {
					confirmOpen = false;
					record(deleteMode === 'trash' ? 'Mover a la Papelera' : 'Eliminar definitivamente');
				}}
			>
				{deleteMode === 'trash' ? 'Mover a la Papelera' : 'Eliminar definitivamente'}
			</Button>
		{/snippet}
	</Dialog>

	<Dialog
		bind:open={emptyOpen}
		size="sm"
		icon={Trash2}
		title="¿Vaciar la Papelera de Macintosh HD?"
		description="Se eliminará todo lo que contiene, no solo lo que has movido con Barrendero. No se puede deshacer."
		closeLabel="Cerrar"
		onclose={() => record('Diálogo cancelado')}
	>
		<dl class="totals">
			<dt>Movido ahora con Barrendero</dt>
			<dd class="bz-mono">108 GB</dd>
			<dt>Ya estaba en la Papelera</dt>
			<dd class="bz-mono">6,8 GB</dd>
			<dt class="total">Se liberarán</dt>
			<dd class="total bz-mono accent">115 GB</dd>
		</dl>
		{#snippet actions()}
			<Button onclick={() => (emptyOpen = false)}>Cancelar</Button>
			<Button
				variant="danger"
				onclick={() => {
					emptyOpen = false;
					record('Vaciar Papelera');
				}}
			>
				Vaciar Papelera
			</Button>
		{/snippet}
	</Dialog>

	<Dialog
		bind:open={noAccessOpen}
		size="sm"
		icon={Lock}
		iconTone="accent"
		title="Vacía la Papelera desde Finder"
		description="Sin «Acceso total al disco», Barrendero no puede ver ni vaciar la Papelera de este disco. Ábrela en Finder y vacíala allí."
		closeLabel="Cerrar"
		onclose={() => record('Diálogo cancelado')}
	>
		<dl class="totals">
			<dt>Movido ahora con Barrendero</dt>
			<dd class="bz-mono">108 GB</dd>
		</dl>
		{#snippet actions()}
			<Button onclick={() => (noAccessOpen = false)}>Cancelar</Button>
			<Button
				variant="primary"
				onclick={() => {
					noAccessOpen = false;
					record('Abrir la Papelera');
				}}
			>
				Abrir la Papelera
			</Button>
		{/snippet}
	</Dialog>

	<Dialog
		bind:open={lockedOpen}
		locked
		closeLabel="Cerrar"
		title="Moviendo a la Papelera…"
		description="Puedes seguir mirando el disco; el diálogo se cierra al terminar."
		onclose={() => record('Diálogo cancelado')}
	>
		<ProgressBar value={50} label="Avance del borrado" />
		{#snippet actions()}
			<Button
				onclick={() => {
					lockedOpen = false;
					record('Borrado terminado');
				}}
			>
				Terminar (solo en el catálogo)
			</Button>
		{/snippet}
	</Dialog>

	<Dialog
		bind:open={goneOpen}
		size="sm"
		title="Quien lo abrió ya no está"
		closeLabel="Cerrar"
		returnFocus={() => fallback}
		onclose={() => {
			openerGone = false;
			record('Diálogo cancelado');
		}}
	>
		{#snippet actions()}
			<Button
				variant="primary"
				onclick={() => {
					goneOpen = false;
					openerGone = false;
				}}
			>
				Cerrar
			</Button>
		{/snippet}
	</Dialog>

	<p class="bz-type-label secondary">
		Última acción: <output class="bz-mono" data-testid="action-log">{log.at(-1) ?? '—'}</output>
	</p>
</section>

<style>
	.split-demo {
		display: flex;
		height: calc(var(--bz-space-40) * 3);
	}

	.split-zone {
		display: flex;
		flex: 1 1 0;
		flex-direction: column;
		justify-content: center;
		gap: var(--bz-space-4);
		min-width: 0;
		padding: var(--bz-space-12);
		border-radius: var(--bz-radius-10);
		background: var(--bz-bg-raised);
		font-size: var(--bz-type-size-13);
	}

	.split-zone[style] {
		flex: none;
	}

	.split-gap {
		flex: none;
		width: var(--bz-space-20);
	}

	.suggestion-grid {
		display: grid;
		grid-template-columns: 2fr 1fr;
		gap: var(--bz-space-24);
		align-items: start;
	}

	.suggestion-list {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-10);
	}

	.suggestion-excluded {
		margin-top: var(--bz-space-24);
	}

	.delete-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(var(--bz-dialog-sm), 1fr));
		gap: var(--bz-space-18);
		align-items: start;
	}

	.rows {
		display: flex;
		flex-direction: column;
		max-width: calc(var(--bz-space-40) * 12);
		margin: 0;
		padding: var(--bz-space-6);
		border-radius: var(--bz-radius-14);
		background: var(--bz-bg-surface);
	}

	.menu-box {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: flex-end;
		gap: var(--bz-space-8);
		min-height: calc(var(--bz-space-56) * 8);
		padding: var(--bz-space-8);
		border-radius: var(--bz-radius-12);
		background: var(--bz-bg-sunken);
	}

	.tip-box {
		position: relative;
		display: flex;
		flex-direction: column;
		min-height: calc(var(--bz-space-56) * 3);
		padding: var(--bz-space-8);
		border-radius: var(--bz-radius-12);
		background: var(--bz-bg-sunken);
	}

	.components {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-16);
	}

	h2,
	h3,
	p {
		margin: 0;
	}

	.secondary {
		color: var(--bz-text-secondary);
	}

	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(calc(var(--bz-space-40) * 9), 1fr));
		gap: var(--bz-space-24);
		align-items: start;
	}

	.card {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-14);
		padding: var(--bz-space-22);
		border-radius: var(--bz-radius-14);
		background: var(--bz-bg-surface);
		border: var(--bz-stroke-1) solid var(--bz-border);
	}

	.card.wide {
		grid-column: 1 / -1;
	}

	.drive-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(var(--bz-card-drive-min), 1fr));
		gap: var(--bz-space-16);
	}

	.skeleton-rows {
		display: flex;
		flex-direction: column;
	}

	h3 {
		font-size: var(--bz-type-size-15);
		font-weight: var(--bz-type-weight-semibold);
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--bz-space-10);
	}

	.stack {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-6);
	}

	.wide-row {
		gap: var(--bz-space-24);
	}

	.size-rows {
		gap: var(--bz-space-12);
		max-width: calc(var(--bz-space-40) * 14);
	}

	.notices-list {
		align-items: flex-start;
		gap: var(--bz-space-24);
	}

	.notices-list > :global(*) {
		flex: 1 1 calc(var(--bz-space-40) * 7);
	}

	.badges {
		gap: var(--bz-space-8);
	}

	.toasts {
		gap: var(--bz-space-14);
		align-items: flex-start;
	}

	.paths {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-2);
		max-height: calc(var(--bz-space-22) * 10);
		margin: 0;
		padding: 0;
		overflow: auto;
		list-style: none;
		border-radius: var(--bz-radius-10);
		background: var(--bz-bg-code);
	}

	.paths li {
		display: flex;
		justify-content: space-between;
		gap: var(--bz-space-12);
		padding: var(--bz-space-10) var(--bz-space-14);
		font-size: var(--bz-type-size-13);
	}

	.path {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--bz-text-body);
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

	.narrow {
		display: flex;
		width: var(--bz-menu-width);
		max-width: 50%;
	}

	.note {
		font-size: var(--bz-type-size-12);
		color: var(--bz-text-secondary);
	}

	.ai-list {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-8);
		margin: 0;
		padding: 0;
		max-width: var(--bz-dialog-lg);
	}
</style>
