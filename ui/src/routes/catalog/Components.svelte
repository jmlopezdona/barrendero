<!--
  Components section of the design system catalog (add-base-components, D8). Mirrors the
  «Componentes» part of docs/design-hifi/05-sistema-de-diseno.png with every variant and state.
  Actions are written to a visible log so the e2e tests can check what each component reports.
-->
<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Lock from '@lucide/svelte/icons/lock';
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
		Dialog,
		IconButton,
		ProgressBar,
		RadioGroup,
		StatTile,
		Toast,
		UsageBar
	} from '#lib/components/index.ts';

	let log = $state<string[]>([]);
	function record(entry: string) {
		log = [...log.slice(-4), entry];
	}

	let normal = $state(false);
	let marked = $state(true);
	let mixed = $state(true);
	let mode = $state<'trash' | 'permanent'>('trash');
	// Before / after deleting 110 GB, to see the resize animation (motion.resize).
	const GB = 1e9;
	let deleted = $state(false);
	let progress = $state(62);
	let confirmOpen = $state(false);
	let emptyOpen = $state(false);
	let deleteMode = $state<'trash' | 'permanent'>('trash');
	const cart = [
		{ path: '~/Library/Developer/Xcode/DerivedData', size: '41,2 GB' },
		{ path: '~/Library/Caches', size: '29,4 GB' },
		{ path: '~/Movies/entrevista-completa.mov', size: '12,1 GB' }
	];
	let chips = $state([
		{ label: 'Caches', detail: '29,4 GB' },
		{ label: 'DerivedData', detail: '41,2 GB' }
	]);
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
			</div>
			<div class="row">
				<Button variant="danger" onclick={() => record('Peligro')}>Peligro</Button>
				<Button variant="primary" disabled onclick={() => record('Deshabilitado')}>
					Deshabilitado
				</Button>
				<Button variant="primary" loading onclick={() => record('Cargando')}>Cargando</Button>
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
			</div>
		</article>
	</div>

	<Dialog
		bind:open={confirmOpen}
		title="Borrar 3 elementos · 82,7 GB"
		description="Revisa la lista antes de confirmar."
		initialFocus="[data-cancel]"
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
			<Button data-cancel onclick={() => (confirmOpen = false)}>Cancelar</Button>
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
		initialFocus="[data-cancel]"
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
			<Button data-cancel onclick={() => (emptyOpen = false)}>Cancelar</Button>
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

	<p class="bz-type-label secondary">
		Última acción: <output class="bz-mono" data-testid="action-log">{log.at(-1) ?? '—'}</output>
	</p>
</section>

<style>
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

	.note {
		font-size: var(--bz-type-size-12);
		color: var(--bz-text-secondary);
	}
</style>
