<!--
  Design system catalog (add-design-tokens, design D7). Development only: +page.ts answers 404
  outside `vite dev`. Everything is rendered by walking tokens.ts, so a new token shows up here
  without touching this page. The components section (add-base-components) is in Components.svelte.
-->
<script lang="ts">
	import { RadioGroup } from '#lib/components/index.ts';
	import { palette, theme } from '#lib/design/theme.svelte.ts';
	import { descriptions, resizeDuration, tokens, type Theme } from '#lib/design/tokens.ts';
	import Components from './Components.svelte';

	type Entry = { name: string; value: string; description?: string };

	/** Groups whose `default` token is documented with the bare name (`accent`, not `accent.default`). */
	const BARE_DEFAULT = new Set(['accent', 'danger', 'success']);

	function displayName(path: string): string {
		const [group] = path.split('.');
		return BARE_DEFAULT.has(group) ? path.replace(/\.default$/, '') : path;
	}

	function cssVar(path: string): string {
		return `--bz-${path
			.split('.')
			.filter((s) => s !== 'default')
			.join('-')}`;
	}

	function flatten(node: object, prefix: string): Entry[] {
		return Object.entries(node).flatMap(([key, value]): Entry[] => {
			const path = `${prefix}.${key}`;
			if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
				return flatten(value, path);
			}
			return [{ name: displayName(path), value: String(value), description: descriptions[path] }];
		});
	}

	const SEMANTIC_GROUPS = [
		'bg',
		'border',
		'text',
		'accent',
		'danger',
		'success',
		'badge',
		'focus',
		'overlay'
	] as const;
	// The colours that depend on the theme come from the palette on screen (add-light-theme): the
	// selector at the top puts `data-theme` on <html>, so the components change too.
	const semantic = $derived(SEMANTIC_GROUPS.flatMap((g) => flatten(palette()[g], g)));
	const kinds = flatten(tokens.kind, 'kind');
	const usage = $derived(
		[...flatten(tokens.usage, 'usage'), ...flatten(palette().usage, 'usage')].sort((a, b) =>
			a.name.localeCompare(b.name)
		)
	);
	const shadows = $derived(flatten(palette().shadow, 'shadow'));
	const THEMES: { value: Theme; label: string }[] = [
		{ value: 'dark', label: 'Oscuro' },
		{ value: 'light', label: 'Claro' }
	];
	const space = Object.keys(tokens.space).map((k) => `space.${k}`);
	/**
	 * Component sizes (add-base-components, D2): icons, controls, dialogs and bars; the icicle and
	 * its tooltip and breadcrumbs (add-icicle-explorer, D2); the menu and the rows of the panel's list
	 * (add-folder-panel); the «Para borrar» bar (add-deletion-cart); the panel's width and its
	 * splitter (add-resizable-panel). `ratio` and `opacity` are plain numbers, not px.
	 */
	const SIZE_GROUPS = [
		'icon',
		'control',
		'dialog',
		'bar',
		'tile',
		'card',
		'icicle',
		'tooltip',
		'crumb',
		'menu',
		'row',
		'cart',
		'explorer',
		'splitter'
	] as const;
	const sizes = [
		...SIZE_GROUPS.flatMap((g) =>
			Object.entries(tokens[g]).map(([k, v]) => ({
				path: `${g}.${k}`,
				value: `${v} px`,
				description: descriptions[`${g}.${k}`]
			}))
		),
		...Object.entries(tokens.ratio).map(([k, v]) => ({
			path: `ratio.${k}`,
			value: String(v),
			description: descriptions[`ratio.${k}`]
		})),
		...Object.entries(tokens.opacity).map(([k, v]) => ({
			path: `opacity.${k}`,
			value: String(v),
			description: descriptions[`opacity.${k}`]
		}))
	];
	const radii = Object.entries(tokens.radius).map(([k, v]) => ({
		path: `radius.${k}`,
		value: v,
		description: descriptions[`radius.${k}`]
	}));

	const SAMPLES: Record<string, string> = {
		display: '62 %',
		'title-1': 'Sugerencias de limpieza',
		'title-2': 'Borrar 2 elementos · 108 GB',
		body: 'Revisa la lista antes de confirmar. Lo movido a la Papelera sigue ocupando espacio.',
		label: 'Analizado hace 2 min · 1,9 M ficheros',
		overline: 'Dentro de Library',
		'mono-sm': '~/Library/Developer/Xcode/DerivedData · 41,2 GB'
	};
	const typeStyles = Object.entries(tokens.type.style);

	/** Bars whose colour is striped (marked and in the Trash): the stripe is part of the token. */
	const STRIPES: Record<string, string> = {
		'usage.trash':
			'repeating-linear-gradient(135deg, var(--bz-usage-trash) 0 var(--bz-space-3), var(--bz-usage-trash-stripe) var(--bz-space-3) var(--bz-space-6))',
		'usage.marked':
			'repeating-linear-gradient(135deg, var(--bz-usage-marked) 0 var(--bz-space-6), var(--bz-usage-marked-stripe) var(--bz-space-6) var(--bz-space-12))'
	};

	// Follows the system preference live, so the reduced-motion check can be done by eye.
	let resizeMs = $state(resizeDuration());
	$effect(() => {
		const query = matchMedia('(prefers-reduced-motion: reduce)');
		const update = () => (resizeMs = resizeDuration());
		query.addEventListener('change', update);
		return () => query.removeEventListener('change', update);
	});

	const easing = `cubic-bezier(${tokens.motion.resize.easing.join(', ')})`;
</script>

<svelte:head>
	<title>Catálogo · Barrendero</title>
</svelte:head>

<div class="page">
	<header>
		<h1 class="bz-type-title-1">Sistema de diseño</h1>
		<p class="bz-type-body secondary">
			Catálogo de tokens (solo en desarrollo). Fuente única:
			<code class="bz-mono">ui/src/lib/design/tokens.json</code> →
			<code class="bz-mono">pnpm tokens</code>.
		</p>
		<RadioGroup
			legend="Tema"
			name="catalog-theme"
			orientation="horizontal"
			options={THEMES}
			value={theme.current}
			onchange={(next) => theme.setChoice(next)}
		/>
	</header>

	<section aria-labelledby="color-semantic">
		<h2 id="color-semantic" class="bz-type-overline secondary">Color · semánticos</h2>
		<div class="swatches">
			{#each semantic as c (c.name)}
				<div class="swatch" data-token={c.name}>
					<div class="chip" style:background={c.value}></div>
					<div class="meta">
						<span class="bz-type-mono-sm">{c.name}</span>
						<span class="bz-type-mono-sm secondary" data-testid="value">{c.value}</span>
						{#if c.description}<span class="bz-type-label secondary">{c.description}</span>{/if}
					</div>
				</div>
			{/each}
		</div>
	</section>

	<section aria-labelledby="color-kind">
		<h2 id="color-kind" class="bz-type-overline secondary">Color · tipo de contenido (kind.*)</h2>
		<div class="kinds">
			{#each kinds as k (k.name)}
				<div class="kind" data-token={k.name} style:background={k.value}>
					<span class="bz-type-label strong">{k.description}</span>
					<span class="kind-foot bz-type-mono-sm">
						<span>{k.name}</span><span data-testid="value">{k.value}</span>
					</span>
				</div>
			{/each}
		</div>
		<p class="bz-type-label secondary">
			Siempre con texto <code class="bz-mono">{palette().text['on-kind']}</code> encima (text.on-kind).
		</p>
	</section>

	<section aria-labelledby="color-usage">
		<h2 id="color-usage" class="bz-type-overline secondary">
			Color · barra de la unidad (usage.*)
		</h2>
		<div class="usage">
			{#each usage as u (u.name)}
				<div class="usage-item" data-token={u.name}>
					<div class="bar" style:background={STRIPES[u.name] ?? u.value}></div>
					<span class="bz-type-mono-sm">{u.name} · <span data-testid="value">{u.value}</span></span>
					{#if u.description}<span class="bz-type-label secondary">{u.description}</span>{/if}
				</div>
			{/each}
		</div>
	</section>

	<section aria-labelledby="typography">
		<h2 id="typography" class="bz-type-overline secondary">
			Tipografía · Inter + JetBrains Mono (incluidas en la app)
		</h2>
		<div class="panel type-list">
			{#each typeStyles as [name, style] (name)}
				<div class="type-row" data-token={`type.style.${name}`}>
					<span class="bz-type-mono-sm secondary">
						{name} · {style.fontSize}/{style.fontWeight}{style.fontFamily.includes('Mono')
							? ' mono'
							: ''}
					</span>
					<span class={`bz-type-${name}`} class:accent-text={name === 'display'}>
						{SAMPLES[name] ?? name}
					</span>
				</div>
			{/each}
		</div>
		<p class="bz-type-label secondary">
			Números siempre en monoespaciada con cifras tabulares: <span class="bz-mono">41,2 GB</span> →
			<span class="bz-mono">11,8 GB</span>.
		</p>
	</section>

	<div class="columns">
		<section aria-labelledby="spacing">
			<h2 id="spacing" class="bz-type-overline secondary">Espaciado</h2>
			<div class="panel space-list">
				{#each space as s (s)}
					<div class="space-row" data-token={s}>
						<span class="bz-type-mono-sm secondary">{s}</span>
						<span class="space-bar" style:width={`var(${cssVar(s)})`}></span>
					</div>
				{/each}
			</div>
		</section>

		<section aria-labelledby="radii">
			<h2 id="radii" class="bz-type-overline secondary">Radios</h2>
			<div class="panel radii">
				{#each radii as r (r.path)}
					<div class="radius-item" data-token={r.path}>
						<div class="radius-box" style:border-radius={`var(${cssVar(r.path)})`}></div>
						<span class="bz-type-mono-sm secondary">
							{r.value}{r.description ? ` · ${r.description}` : ''}
						</span>
					</div>
				{/each}
			</div>
		</section>

		<section aria-labelledby="sizes">
			<h2 id="sizes" class="bz-type-overline secondary">Tamaños de componentes</h2>
			<dl class="panel motion">
				{#each sizes as s (s.path)}
					<div class="size-row" data-token={s.path}>
						<dt class="bz-type-mono-sm">{s.path}</dt>
						<dd class="bz-type-label secondary">
							<span data-testid="value">{s.value}</span>{s.description ? ` · ${s.description}` : ''}
						</dd>
					</div>
				{/each}
			</dl>
		</section>

		<section aria-labelledby="motion">
			<h2 id="motion" class="bz-type-overline secondary">Movimiento y elevación</h2>
			<dl class="panel motion">
				<dt class="bz-type-mono-sm">motion.resize</dt>
				<dd class="bz-type-label secondary">
					<span data-testid="resize-duration">{resizeMs} ms</span> · {easing} · icicle y barras
				</dd>
				<dt class="bz-type-mono-sm">motion.fast</dt>
				<dd class="bz-type-label secondary">{tokens.motion.fast.duration} ms · hover y foco</dd>
				<dt class="bz-type-mono-sm">motion.shimmer</dt>
				<dd class="bz-type-label secondary">
					{tokens.motion.shimmer.duration} ms · brillo de la barra de progreso
				</dd>
				<dt class="bz-type-mono-sm">motion.toast</dt>
				<dd class="bz-type-label secondary">
					{tokens.motion.toast.duration} ms · aviso de unidad conectada o desconectada
				</dd>
				<dt class="bz-type-mono-sm">reduced-motion</dt>
				<dd class="bz-type-label secondary">Transiciones de tamaño a 0 ms</dd>
				{#each Object.entries(tokens.stroke) as [key, px] (key)}
					<dt class="bz-type-mono-sm">stroke.{key}</dt>
					<dd class="bz-type-label secondary">{px} px · {descriptions[`stroke.${key}`]}</dd>
				{/each}
				<dt class="bz-type-mono-sm">target.min</dt>
				<dd class="bz-type-label secondary">
					{tokens.target.min} px ({tokens.target.dense} px en listas densas)
				</dd>
			</dl>
			<div class="shadows">
				{#each shadows as s (s.name)}
					<div class="shadow" data-token={s.name} style:box-shadow={s.value}>
						<span class="bz-type-mono-sm">{s.name}</span>
						<span class="bz-type-label secondary" data-testid="value">{s.value}</span>
					</div>
				{/each}
			</div>
		</section>
	</div>

	<Components />
</div>

<style>
	.page {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-48);
		padding: var(--bz-space-48) var(--bz-space-56);
	}

	header {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-4);
		padding-bottom: var(--bz-space-24);
		border-bottom: var(--bz-stroke-1) solid var(--bz-border);
	}

	h1,
	h2,
	p,
	dl,
	dd {
		margin: 0;
	}

	section {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-16);
	}

	code {
		color: var(--bz-text-body);
	}

	.secondary {
		color: var(--bz-text-secondary);
	}

	.strong {
		font-weight: var(--bz-type-weight-semibold);
	}

	.accent-text {
		color: var(--bz-accent);
	}

	.panel {
		padding: var(--bz-space-18) var(--bz-space-20);
		border-radius: var(--bz-radius-14);
		background: var(--bz-bg-surface);
		border: var(--bz-stroke-1) solid var(--bz-border);
	}

	.swatches,
	.kinds {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(calc(var(--bz-space-40) * 5), 1fr));
		gap: var(--bz-space-12);
	}

	.swatch {
		display: flex;
		flex-direction: column;
		border-radius: var(--bz-radius-12);
		overflow: hidden;
		border: var(--bz-stroke-1) solid var(--bz-border);
		background: var(--bz-bg-surface);
	}

	.chip {
		height: calc(var(--bz-space-32) * 2);
		border-bottom: var(--bz-stroke-1) solid var(--bz-border);
	}

	.meta {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-2);
		padding: var(--bz-space-10) var(--bz-space-12);
	}

	.kind {
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		min-height: calc(var(--bz-space-32) * 2);
		padding: var(--bz-space-10) var(--bz-space-12);
		border-radius: var(--bz-radius-10);
		color: var(--bz-text-on-kind);
	}

	.kind-foot {
		display: flex;
		justify-content: space-between;
		gap: var(--bz-space-8);
	}

	.usage {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(calc(var(--bz-space-40) * 5), 1fr));
		gap: var(--bz-space-16);
	}

	.usage-item {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-6);
	}

	.bar {
		height: var(--bz-space-18);
		border-radius: var(--bz-radius-4);
		border: var(--bz-stroke-1) solid var(--bz-border-strong);
	}

	.type-list {
		display: flex;
		flex-direction: column;
		padding: 0;
	}

	.type-row {
		display: grid;
		grid-template-columns: calc(var(--bz-space-40) * 4) 1fr;
		align-items: center;
		gap: var(--bz-space-16);
		padding: var(--bz-space-14) var(--bz-space-20);
		border-bottom: var(--bz-stroke-1) solid var(--bz-border);
	}

	.type-row:last-child {
		border-bottom: none;
	}

	.columns {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(calc(var(--bz-space-40) * 7), 1fr));
		gap: var(--bz-space-24);
		align-items: start;
	}

	.space-list {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-6);
	}

	.space-row {
		display: grid;
		grid-template-columns: calc(var(--bz-space-48) * 2) 1fr;
		align-items: center;
	}

	.space-bar {
		height: var(--bz-space-8);
		border-radius: var(--bz-radius-2);
		background: var(--bz-accent);
	}

	.radii {
		display: flex;
		flex-wrap: wrap;
		gap: var(--bz-space-16);
	}

	.radius-item {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-6);
	}

	.radius-box {
		width: var(--bz-space-48);
		height: var(--bz-space-48);
		background: var(--bz-bg-raised);
		border: var(--bz-stroke-2) solid var(--bz-kind-dev);
	}

	.motion {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: var(--bz-space-10) var(--bz-space-16);
	}

	.size-row {
		display: contents;
	}

	.shadows {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-16);
		padding-top: var(--bz-space-8);
	}

	.shadow {
		display: flex;
		flex-direction: column;
		gap: var(--bz-space-2);
		padding: var(--bz-space-12) var(--bz-space-14);
		border-radius: var(--bz-radius-12);
		background: var(--bz-bg-raised);
	}
</style>
