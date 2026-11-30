// Spanish texts of the interface (add-i18n-foundation, D1). This file defines the shape of every
// dictionary: `en.ts` must have the same keys and signatures. Functions receive data already
// formatted (sizes, counts) or a number when the text has a plural. Glossary and tone:
// docs/04-diseno-ui.md §2.9.

/** Title and explanation of one rule (add-suggestions-screen, D5). */
export type RuleTexts = {
	/** `n` folders found, `count` the same number formatted. */
	title: (n: number, count: string) => string;
	/** `days`: the age the rule asks for, formatted; `null` if it asks for none. */
	text: (n: number, days: string | null) => string;
};

export const es = {
	common: {
		appName: 'Barrendero',
		breadcrumbs: 'Ruta',
		drives: 'Unidades',
		backToDrives: 'Volver a Unidades',
		close: 'Cerrar',
		retry: 'Reintentar',
		removeItem: (label: string) => `Quitar ${label}`
	},
	/** Names the OS gives to its own things, per OS. */
	os: {
		trash: { macos: 'Papelera', windows: 'Papelera de reciclaje' },
		showInFileManager: { macos: 'Mostrar en Finder', windows: 'Mostrar en el Explorador' },
		fileManager: { macos: 'Finder', windows: 'el Explorador' },
		/** The system's own name (add-light-theme: «… el modo claro u oscuro de macOS»). */
		name: { macos: 'macOS', windows: 'Windows' }
	},
	drives: {
		subtitle: 'Elige una unidad para ver qué carpetas ocupan el espacio',
		footnote:
			'Los porcentajes vienen del sistema de ficheros y se muestran al instante; el análisis de carpetas empieza solo cuando pulsas «Analizar».',
		analyze: 'Analizar',
		analyzeDrive: (name: string) => `Analizar ${name}`,
		notScanned: 'Sin analizar',
		/** «Analizado hace 3 h (parcial)»: the saved scan was stopped (add-scan-cache). */
		partialScan: (ago: string) => `${ago} (parcial)`,
		viewLastScan: 'Ver último análisis',
		viewLastScanDrive: (name: string) => `Ver último análisis de ${name}`,
		openErrorTitle: (name: string) => `No se pudo abrir el último análisis de «${name}»`,
		/** Why a saved scan could not be opened, by `OpenSavedScanError` code. */
		openError: {
			damaged: 'El fichero guardado estaba dañado y se ha descartado. Vuelve a analizar la unidad.',
			noSavedScan: 'Ya no hay ningún análisis guardado de esta unidad. Vuelve a analizarla.',
			driveGone: 'La unidad ya no está conectada.',
			alreadyRunning: 'Hay un análisis en curso. Espera a que termine o cancélalo.'
		},
		free: (size: string) => `${size} libres`,
		usageSummary: (percent: string, used: string, total: string, free: string) =>
			`${percent} usado: ${used} de ${total}, ${free} libres`,
		unresponsive: 'No responde',
		noSpaceData: 'Sin datos de espacio',
		/** Name of a Windows drive without a volume label: «Disco local (D:)». */
		localDisk: 'Disco local',
		kind: {
			internalSsd: 'SSD interno',
			internalHdd: 'Disco duro',
			internalUnknown: 'Unidad interna',
			externalSsd: 'SSD externo',
			externalHdd: 'Disco duro externo',
			externalUnknown: 'Unidad externa',
			removable: 'Extraíble',
			network: 'Unidad de red'
		},
		loadErrorTitle: 'No se pudieron leer las unidades',
		noDrives: 'El sistema no ha informado de ninguna unidad.',
		connected: (name: string) => `Se ha conectado «${name}»`,
		disconnected: (name: string) => `Se ha desconectado «${name}»`,
		connectedDetail: 'Ya aparece en la lista de unidades.',
		disconnectedDetail: 'Ya no aparece en la lista de unidades.'
	},
	scan: {
		scanning: (drive: string) => `Analizando ${drive}`,
		cancelling: 'Cancelando…',
		cancel: 'Cancelar',
		explorePartial: 'Explorar resultados parciales',
		progressLabel: 'Progreso del análisis',
		walked: (walked: string, used: string) =>
			`${walked} recorridos de los ${used} que el sistema reporta como usados`,
		calculating: 'Calculando…',
		remaining: (time: string) => `Quedan unos ${time}`,
		finishingReads: 'Terminando las lecturas en curso…',
		reading: 'Leyendo',
		stats: 'Estadísticas',
		files: 'Ficheros',
		folders: 'Carpetas',
		speed: 'Velocidad',
		time: 'Tiempo',
		largestTitle: 'Lo más grande encontrado hasta ahora',
		largestHint: 'Se reordena en vivo',
		largestWaiting: 'Buscando las carpetas más grandes…',
		notices: 'Avisos',
		unreadableTitle: (n: number, count: string) =>
			n === 1 ? '1 carpeta sin permiso de lectura' : `${count} carpetas sin permiso de lectura`,
		unreadableText: {
			macos: 'Su tamaño no se cuenta. Suelen ser carpetas de otros usuarios o del sistema.',
			windows: 'Su tamaño no se cuenta. Suelen ser carpetas del sistema o de otros usuarios.'
		},
		/** «193 carpetas protegidas por macOS»: `EPERM`, privacy or SIP (add-permissions-onboarding). */
		restrictedTitle: (n: number, count: string) =>
			n === 1 ? '1 carpeta protegida por macOS' : `${count} carpetas protegidas por macOS`,
		/** By whether Barrendero has Full Disk Access. */
		restrictedText: {
			missing:
				'Su tamaño no se cuenta. Muchas se pueden leer si concedes «Acceso total al disco» a Barrendero.',
			granted:
				'Su tamaño no se cuenta. Las protege la Protección de la integridad del sistema (SIP); ningún permiso las abre.'
		},
		showList: 'Ver lista',
		skipped: {
			macos: {
				title: 'Se omiten otros volúmenes',
				text: '/Volumes y los firmlinks de APFS no se recorren dos veces.'
			},
			windows: {
				title: 'No se siguen enlaces ni otras unidades',
				text: 'Las unidades montadas en carpetas, los enlaces simbólicos y las uniones no se recorren.'
			}
		},
		unreadableListLabel: 'Carpetas sin permiso de lectura',
		unreadableListDescription:
			'Su contenido no se ha podido leer, así que su tamaño no se cuenta en el análisis.',
		andMore: (count: string) => `Y ${count} más.`,
		unmountedTitle: (drive: string) => `Se ha desconectado «${drive}»`,
		unmountedText:
			'El análisis no se puede completar porque la unidad ya no está conectada. Vuelve a conectarla y analízala de nuevo.',
		failedTitle: (drive: string) => `No se pudo analizar «${drive}»`,
		unreadableRoot: 'No se puede leer la carpeta de la unidad.',
		rejected: {
			alreadyRunning: 'Ya hay un análisis en curso.',
			driveGone: 'La unidad ya no está conectada.',
			driveUnresponsive: 'La unidad no responde.',
			drivesUnavailable: 'No se pudo consultar la lista de unidades.'
		},
		announce: {
			stopping: 'Cancelando el análisis',
			complete: 'Análisis completado',
			stopped: 'Análisis detenido',
			failed: 'El análisis no se ha podido completar'
		}
	},
	/** Permissions of the process (add-permissions-onboarding, RF-PER-1, RF-PER-2). */
	permissions: {
		bannerLabel: 'Permisos',
		bannerTitle: 'Concede «Acceso total al disco» a Barrendero',
		bannerText:
			'Sin este permiso macOS oculta parte de ~/Library, Mail y Mensajes, y el análisis se queda corto en el espacio usado.',
		reopenText: 'Si ya lo has concedido, reabre Barrendero para que surta efecto.',
		openSettings: 'Abrir Ajustes del Sistema',
		notNow: 'Ahora no',
		reopen: 'Reabrir Barrendero',
		granted: 'Barrendero ya tiene «Acceso total al disco»',
		settingsFailed: 'No se pudo abrir Ajustes del Sistema',
		runAsAdmin: 'Ejecutar como administrador',
		relaunchTitle: '¿Abrir Barrendero como administrador?',
		relaunchText:
			'Barrendero se cerrará y se volverá a abrir como administrador para leer las carpetas restringidas. Se detendrá el análisis en curso, y las unidades de red conectadas pueden no aparecer.',
		relaunchConfirm: 'Abrir como administrador',
		cancel: 'Cancelar',
		relaunchCancelled: 'No se ha concedido el permiso de administrador',
		relaunchFailed: 'No se pudo abrir Barrendero como administrador'
	},
	/** The Sugerencias screen (add-suggestions-screen). */
	suggest: {
		/** The access in the Explorer header. */
		open: 'Sugerencias',
		openWithTotal: (size: string) => `Sugerencias · ${size}`,
		back: 'Volver al explorador',
		title: 'Sugerencias de limpieza',
		intro: (os: string) =>
			`Sitios que suelen acumular basura en ${os}. Lo marcado como «Seguro» se regenera solo; «Revisar» puede contener algo que quieras conservar.`,
		osName: { macos: 'macOS', windows: 'Windows' },
		safety: { safe: 'Seguro', review: 'Revisar' },
		groups: {
			dev: 'Desarrollo',
			caches: 'Cachés',
			system: 'Sistema y apps',
			downloads: 'Descargas'
		},
		loading: 'Buscando sugerencias',
		emptyTitle: 'No hay sugerencias en este análisis',
		emptyText:
			'Las reglas no han encontrado cachés, temporales ni carpetas de compilación que merezca la pena borrar. Puedes seguir buscando en el explorador.',
		errorTitle: 'No se han podido calcular las sugerencias',
		summary: {
			label: 'Resumen de lo seleccionado',
			heading: 'Seleccionado',
			count: (selected: string, all: string) => `${selected} de ${all} sugerencias`,
			freeAfter: (free: string) => `hasta ${free} libres al borrarlas`,
			freeAfterTrash: (free: string, trash: string) =>
				`hasta ${free} libres al borrarlas y vaciar la ${trash}`,
			nothing: 'marca las que quieras borrar',
			searching: 'Buscando sugerencias…',
			onlySafe: 'Solo las seguras',
			none: 'Ninguna',
			review: 'Revisar y borrar…',
			note: 'Las sugerencias usan el último análisis. Al borrar, el explorador actualiza los tamaños sin volver a analizar.',
			/** Announced when the selection changes. */
			announce: (total: string, selected: string, all: string) =>
				`Seleccionado: ${total}, ${selected} de ${all} sugerencias`
		},
		trash: {
			text: (trash: string) =>
				`Ya está en la ${trash}, pero sigue ocupando espacio hasta que la vacíes.`,
			noAccess: (trash: string, fileManager: string) =>
				`Barrendero no puede leer la ${trash} sin «Acceso total al disco». Puedes vaciarla desde ${fileManager}.`
		},
		/** The confirmation with one row per suggestion. */
		confirmTitle: (n: number, count: string, size: string) =>
			n === 1 ? `Borrar 1 sugerencia · ${size}` : `Borrar ${count} sugerencias · ${size}`,
		folders: (n: number, count: string) => (n === 1 ? '1 carpeta' : `${count} carpetas`),
		items: (n: number, count: string) => (n === 1 ? '1 elemento' : `${count} elementos`),
		/** The result of a deletion from Sugerencias: what was deleted whole, in one line. */
		resultRest: (n: number, count: string) =>
			n === 1 ? '1 elemento más' : `${count} elementos más`,
		/**
		 * What a rule left out (add-suggestion-exclusions): on a card with something to delete,
		 * «Sin contar …»; on one without, why it cannot be suggested.
		 */
		excluded: {
			unreadable: (n: number, count: string) =>
				n === 1 ? '1 carpeta sin permiso' : `${count} carpetas sin permiso`,
			protected: (n: number, count: string, size: string) =>
				n === 1 ? `1 carpeta protegida · ${size}` : `${count} carpetas protegidas · ${size}`,
			both: (unreadable: string, protectedText: string) => `${unreadable} y ${protectedText}`,
			notCounted: (what: string) => `Sin contar ${what}`,
			unreadableOnly: (what: string) => `No se ha podido leer: ${what}`,
			protectedOnly: (n: number, count: string, size: string) =>
				n === 1
					? `Protegida: no se puede borrar · ${size}`
					: `${count} carpetas protegidas: no se pueden borrar · ${size}`,
			mixed: (what: string) => `No se puede sugerir: ${what}`,
			/** Opens the scan notices of the Explorer. */
			notices: 'Ver los avisos del análisis'
		},
		/**
		 * Title and explanation of each rule of rules/suggestions.toml, by its id. `n` and `count`
		 * are the folders found; `days`, the age the rule asks for (already formatted).
		 */
		rules: {
			'xcode-derived-data': {
				title: () => 'Xcode DerivedData',
				text: () => 'Xcode la vuelve a generar en la siguiente compilación.'
			},
			'xcode-device-support': {
				title: () => 'Soporte de dispositivos de Xcode',
				text: () =>
					'Símbolos de versiones de iOS para depurar en un dispositivo. Xcode los vuelve a descargar al conectar uno con esa versión.'
			},
			'xcode-archives': {
				title: () => 'Archivos de Xcode',
				text: () =>
					'Versiones archivadas para publicar en el App Store. Consérvalas si aún depuras esas versiones.'
			},
			'simulator-caches': {
				title: () => 'Cachés del simulador de iOS',
				text: () => 'El simulador las vuelve a crear cuando las necesita.'
			},
			'npm-cache': {
				title: () => 'Caché de npm',
				text: () => 'npm vuelve a descargar los paquetes cuando los necesita.'
			},
			'npm-cache-windows': {
				title: () => 'Caché de npm',
				text: () => 'npm vuelve a descargar los paquetes cuando los necesita.'
			},
			'nuget-cache': {
				title: () => 'Caché de NuGet',
				text: () => 'Se descarga de nuevo al compilar.'
			},
			'gradle-cache': {
				title: () => 'Caché de Gradle',
				text: () => 'Gradle vuelve a descargar las dependencias en la siguiente compilación.'
			},
			'cargo-registry': {
				title: () => 'Registro de Cargo',
				text: () => 'Cargo vuelve a descargar los paquetes en la siguiente compilación.'
			},
			'node-modules': {
				title: (n: number, count: string) =>
					n === 1 ? 'node_modules' : `node_modules (${count} carpetas)`,
				text: (n: number, days: string | null) =>
					days === null
						? 'Se reinstalan con npm install.'
						: n === 1
							? `Se reinstala con npm install. No se ha modificado en los últimos ${days} días.`
							: `Se reinstalan con npm install. Ninguna se ha modificado en los últimos ${days} días.`
			},
			'rust-target': {
				title: (n: number, count: string) =>
					n === 1 ? 'target de Rust' : `target de Rust (${count} carpetas)`,
				text: (n: number, days: string | null) =>
					days === null
						? 'Cargo las vuelve a generar al compilar.'
						: n === 1
							? `Cargo la vuelve a generar al compilar. No se ha modificado en los últimos ${days} días.`
							: `Cargo las vuelve a generar al compilar. Ninguna se ha modificado en los últimos ${days} días.`
			},
			'homebrew-cache': {
				title: () => 'Caché de Homebrew',
				text: () =>
					'Descargas de lo que ya está instalado. Homebrew las vuelve a bajar si las necesita.'
			},
			'user-caches': {
				title: () => 'Cachés de usuario',
				text: () => 'Las apps las vuelven a crear cuando las necesitan.'
			},
			'user-logs': {
				title: () => 'Registros de usuario',
				text: () => 'Registros de las apps; solo sirven para diagnosticar problemas pasados.'
			},
			'user-temp': {
				title: () => 'Ficheros temporales',
				text: () => 'Temporales de instaladores y de apps que ya se cerraron.'
			},
			'windows-update': {
				title: () => 'Caché de Windows Update',
				text: () =>
					'Actualizaciones ya descargadas. Windows las borra solo cuando ya no las necesita; si ocupa mucho, prueba Configuración › Sistema › Almacenamiento › Archivos temporales.'
			}
		} satisfies Record<string, RuleTexts>
	},
	explore: {
		kinds: {
			sys: 'Sistema',
			docs: 'Documentos',
			cache: 'Cachés',
			dev: 'Desarrollo',
			media: 'Multimedia',
			apps: 'Aplicaciones'
		},
		legend: 'Tipos de contenido',
		fileLegend: 'Fichero ≥ 1 GB',
		otherFiles: 'Otros ficheros',
		file: 'Fichero',
		/** Big figure and the text after it: «212 GB» «libres de 995 GB». */
		freeOf: (total: string) => `libres de ${total}`,
		used: 'En uso',
		free: 'Libre',
		usageSummary: (used: string, free: string, total: string) =>
			`En uso ${used}, libre ${free} de ${total}`,
		space: 'Espacio de la unidad',
		partial: 'Análisis parcial',
		scannedAgo: {
			now: 'Analizado hace un momento',
			minutes: (n: number) => `Analizado hace ${n} min`,
			hours: (n: number) => `Analizado hace ${n} h`,
			days: (n: number) => (n === 1 ? 'Analizado hace 1 día' : `Analizado hace ${n} días`)
		},
		files: (n: number, count: string) => (n === 1 ? '1 fichero' : `${count} ficheros`),
		rescan: 'Reanalizar',
		/** The scan's notices, in the Explorer (add-explorer-scan-notices). */
		notices: {
			/** Header access: «214 carpetas sin acceso». */
			access: (n: number, count: string) =>
				n === 1 ? '1 carpeta sin acceso' : `${count} carpetas sin acceso`,
			accessLabel: (access: string) => `${access}. Ver avisos del análisis`,
			title: 'Avisos del análisis',
			intro: 'Lo que este análisis no pudo leer o no recorre, y su tamaño no está en el total.',
			/** By Full Disk Access now: the scan was made before. */
			restrictedText: {
				missing:
					'Su tamaño no se cuenta. Muchas se pueden leer si concedes «Acceso total al disco» a Barrendero y vuelves a analizar.',
				granted:
					'Su tamaño no se cuenta. Si el análisis se hizo sin «Acceso total al disco», reanaliza para leer las que ahora se pueden abrir; las que protege SIP no se abren con ningún permiso.'
			},
			/** Windows, by whether Barrendero runs as administrator now. */
			windowsText: {
				notElevated:
					'Su tamaño no se cuenta. Suelen ser carpetas del sistema o de otros usuarios. Como administrador se pueden leer las restringidas si vuelves a analizar.',
				elevated:
					'Su tamaño no se cuenta. Suelen ser carpetas del sistema o de otros usuarios. Si el análisis se hizo sin permisos de administrador, reanaliza para leer las restringidas.'
			},
			relaunchText:
				'Barrendero se cerrará y se volverá a abrir como administrador. Podrás volver a abrir este análisis desde Unidades y reanalizar la unidad para leer las carpetas restringidas. Las unidades de red conectadas pueden no aparecer.'
		},
		map: 'Mapa de carpetas',
		/** Treemap / Icicle selector next to the breadcrumbs (add-treemap-view). */
		mapView: { label: 'Vista del mapa', icicle: 'Icicle', treemap: 'Treemap' },
		/**
		 * The tooltip toggle next to the map view (add-tooltip-toggle): a fixed name, its state goes in
		 * `aria-pressed`.
		 */
		tooltips: { label: 'Detalles al pasar el puntero' },
		hint: 'Clic: entrar · clic derecho: acciones · Espacio: marcar',
		/** «78,0 % del disco · Sistema». */
		share: (percent: string, kind: string) => `${percent} del disco · ${kind}`,
		selection: 'Selección',
		/** Accessible name of the splitter between the icicle and the panel (add-resizable-panel). */
		panelWidth: 'Ancho del panel',
		block: {
			folder: (name: string, size: string) => `${name}, ${size}`,
			file: (name: string, size: string) => `Fichero ${name}, ${size}`,
			other: (size: string) => `Otros ficheros, ${size}`,
			unreadable: (name: string, size: string) => `${name}, ${size}, sin permiso de lectura`,
			up: (name: string, size: string) => `${name}, ${size}. Subir un nivel`,
			/** Said after the rest of a protected folder's label (add-protected-paths). */
			protectedFolder: (label: string) => `${label}, protegida`,
			/** A large file is «un fichero»: masculine in Spanish. */
			protectedFile: (label: string) => `${label}, protegido`,
			/** Said last for what is marked, or inside a marked folder (add-deletion-cart). */
			markedFolder: (label: string) => `${label}, marcada`,
			markedFile: (label: string) => `${label}, marcado`
		},
		/** Paths Barrendero never deletes (add-protected-paths). */
		protected: {
			/** Accessible name and tooltip of the padlock of a row. */
			label: 'Protegida',
			/** Line of the selection card. */
			card: 'Protegida: no se puede borrar desde Barrendero'
		},
		showing: (name: string) => `Mostrando ${name}`,
		/** Panel with the children of the focus (add-folder-panel). */
		panel: {
			title: (name: string) => `Dentro de ${name}`,
			items: (n: number, count: string) => (n === 1 ? '1 elemento' : `${count} elementos`),
			/** Footer when the list is cut at 200: «y 1.800 más». */
			rest: (count: string) => `y ${count} más`,
			empty: 'No hay nada dentro',
			/** Accessible name of the button above the panel's title that goes up one level («↑ Users»). */
			up: (name: string) => `Subir a ${name}`,
			list: (name: string) => `Contenido de ${name}`
		},
		/** Context menu of a block or a row (add-folder-panel). */
		menu: {
			label: (name: string) => `Acciones de ${name}`,
			copyPath: 'Copiar ruta',
			mark: 'Marcar para borrar',
			unmark: 'Quitar de «Para borrar»',
			/** Shortcut shown after «Marcar para borrar». */
			spaceKey: 'Espacio',
			/** Scanning one folder again (add-folder-rescan); also in the selection card. */
			rescanFolder: 'Volver a analizar esta carpeta'
		},
		/** The deletion cart (add-deletion-cart). */
		cart: {
			title: 'Para borrar',
			/** Accessible name of a row's checkbox. */
			checkbox: (name: string) => `Marcar ${name} para borrar`,
			/** Why an item cannot be marked, under «Marcar para borrar» and announced on Espacio. */
			reasons: {
				protected: 'Protegida: no se puede borrar',
				loose: 'Ficheros sueltos: no se pueden marcar en bloque',
				inside: 'Ya incluida en una carpeta marcada'
			},
			/** In the bar while nothing is marked. */
			empty:
				'Marca carpetas o ficheros grandes (casilla, clic derecho o Espacio) para ver cuánto espacio recuperarías antes de borrar nada.',
			review: 'Revisar y borrar…',
			remove: (name: string) => `Quitar ${name}`,
			list: 'Marcadas para borrar',
			/** The chip that unfolds the bar: «+12», announced «Ver las 12 restantes». */
			more: (count: string) => `+${count}`,
			moreLabel: (n: number, count: string) =>
				n === 1 ? 'Ver la restante' : `Ver las ${count} restantes`,
			less: 'Ver menos',
			/** Segment and legend of the drive bar. */
			marked: 'Marcado',
			/** «→ hasta 320 GB libres al borrar lo marcado». */
			freeAfter: (free: string) => `→ hasta ${free} libres al borrar lo marcado`,
			usageSummary: (used: string, marked: string, free: string, total: string) =>
				`En uso ${used}, marcado ${marked}, libre ${free} de ${total}`,
			/** Live region. */
			announceMarked: (name: string, total: string) =>
				`${name} marcada para borrar. Total: ${total}`,
			announceUnmarked: (name: string, total: string) =>
				`${name} quitada de «Para borrar». Total: ${total}`
		},
		/** The deletion dialog, its progress, its result and the notice after it (add-deletion-dialog). */
		deletion: {
			title: (n: number, count: string, size: string) =>
				n === 1 ? `Borrar 1 elemento · ${size}` : `Borrar ${count} elementos · ${size}`,
			description: 'Revisa la lista antes de confirmar.',
			paths: 'Elementos que se van a borrar',
			how: 'Cómo borrar',
			trash: (trash: string) => `Mover a la ${trash}`,
			trashHelp: (trash: string) =>
				`Se puede deshacer. Sigue ocupando espacio hasta que vacíes la ${trash}.`,
			permanent: 'Eliminar definitivamente',
			permanentHelp: 'Libera el espacio al momento. No se puede deshacer.',
			cancel: 'Cancelar',
			deletingTrash: (trash: string) => `Moviendo a la ${trash}…`,
			deletingPermanent: 'Eliminando definitivamente…',
			deletingHelp: 'Puedes seguir mirando el disco; el diálogo se cierra al terminar.',
			progress: (done: string, total: string, bytes: string, all: string) =>
				`Borrando ${done} de ${total}… · ${bytes} de ${all}`,
			progressLabel: 'Avance del borrado',
			resultTitle: 'Borrado con fallos',
			/** First sentence of the result: what was freed or moved. */
			freed: (size: string) => `Se han liberado ${size}.`,
			moved: (size: string, trash: string) => `Se han movido ${size} a la ${trash}.`,
			partialCount: (n: number, count: string) =>
				n === 1 ? '1 elemento se borró en parte' : `${count} elementos se borraron en parte`,
			failedCount: (n: number, count: string, toTrash: boolean) =>
				n === 1
					? `1 elemento no se ${toTrash ? 'movió' : 'borró'}`
					: `${count} elementos no se ${toTrash ? 'movieron' : 'borraron'}`,
			/** Joins «1 elemento se borró en parte» and «1 no se borró» into one sentence. */
			and: (parts: string[]) => `${parts.join(' y ')}.`,
			/** One line per item of the result. */
			deleted: (trash: string | undefined) =>
				trash ? `Se movió a la ${trash}.` : 'Se eliminó definitivamente.',
			gone: 'Ya no estaba en el disco.',
			partial: (freed: string, remaining: string) =>
				`Se borró en parte: liberados ${freed}, quedan ${remaining}.`,
			failed: (toTrash: boolean, reason: string) =>
				`No se ${toTrash ? 'movió' : 'borró'}. ${reason}. Sigue en «Para borrar».`,
			more: (count: string) => `y ${count} más`,
			/** Why an item, or something inside it, was not deleted (`DeleteFailure`). */
			reasons: {
				noTrash: (trash: string) => `Esta unidad no tiene ${trash} o no cabe en ella`,
				changed: 'Ha cambiado desde el análisis',
				inUse: 'En uso por otra app',
				permissionDenied: 'Sin permiso',
				otherVolume: 'Hay otro volumen montado dentro',
				protected: 'Está protegida',
				failed: 'Error del sistema'
			},
			status: { deleted: 'Borrado', partial: 'Borrado en parte', failed: 'No borrado' },
			offer: 'Eliminar definitivamente…',
			close: 'Cerrar',
			rejectedTitle: 'No se ha borrado nada',
			/** Why the backend refused the whole request (`DeleteError`). */
			rejected: {
				protected: (name: string) =>
					`«${name}» está protegida: Barrendero no la borra. No se ha tocado ningún elemento; tus marcas siguen como estaban.`,
				noSuchNode: (name: string) =>
					`«${name}» ya no está en el análisis. No se ha tocado ningún elemento.`,
				unreadableName: (name: string) =>
					`El nombre de «${name}» no se pudo leer bien y Barrendero no se arriesga a borrarlo. No se ha tocado ningún elemento.`,
				scanNotOpen:
					'El análisis ya no está abierto. Vuelve a Unidades y analiza la unidad otra vez.',
				alreadyDeleting: 'Ya hay un borrado en curso. Espera a que termine y vuelve a intentarlo.',
				empty: 'No hay nada marcado.',
				failed: 'El borrado se detuvo por un error inesperado. No se ha tocado nada más.'
			},
			/** A mark that was gone when the dialog was opened. */
			goneTitle: 'Ya no está en el análisis',
			goneText: (name: string) => `«${name}» se ha quitado de «Para borrar».`,
			toastTrash: (trash: string, size: string) => `Movido a la ${trash}: ${size}`,
			toastTrashDetail: (trash: string) => `Seguirá ocupando espacio hasta que vacíes la ${trash}.`,
			toastPermanent: (size: string) => `Eliminado definitivamente: ${size}`,
			toastPermanentDetail: (free: string) => `Ahora tienes ${free} libres.`,
			/** «Deshacer» in the notice after the Trash, and what it says after (add-undo-delete). */
			undo: 'Deshacer',
			restored: (trash: string, size: string) => `Restaurado desde la ${trash}: ${size}`,
			undoFailedTitle: (n: number, count: string) =>
				n === 1 ? 'No se ha restaurado 1 elemento' : `No se han restaurado ${count} elementos`,
			undoFailedItem: (name: string, reason: string) => `${name}: ${reason}.`,
			/** Why an item was not restored (`UndoFailure`). */
			undoReasons: {
				occupied: (trash: string) => `ya hay algo con ese nombre en su sitio. Sigue en la ${trash}`,
				notInTrash: (trash: string) => `ya no está en la ${trash}`,
				parentGone: (trash: string) => `su carpeta ya no existe. Sigue en la ${trash}`,
				inUse: (trash: string) => `está en uso. Sigue en la ${trash}`,
				permissionDenied: (trash: string) => `sin permiso. Sigue en la ${trash}`,
				failed: (trash: string) => `error del sistema. Sigue en la ${trash}`
			},
			undoRejectedTitle: 'No se ha podido deshacer',
			/** Why the backend refused to undo (`UndoError`). */
			undoRejected: {
				nothingToUndo: (trash: string) =>
					`Este borrado ya no se puede deshacer desde aquí. Lo movido sigue en la ${trash}.`,
				scanNotOpen: (trash: string) =>
					`El análisis ya no está abierto. Lo movido sigue en la ${trash}.`,
				alreadyDeleting: () =>
					'Ya hay un borrado en curso. Espera a que termine y vuelve a intentarlo.',
				failed: (trash: string) =>
					`Se detuvo por un error inesperado. Lo que no se restauró sigue en la ${trash}.`
			},
			/** Segment and legend of the drive bar: «En Papelera». */
			inTrash: (trash: string) => `En ${trash}`,
			freeAfterTrash: (free: string, trash: string) =>
				`→ hasta ${free} libres al borrar lo marcado y vaciar la ${trash}`,
			/** Emptying the Trash of the drive (add-empty-trash). */
			emptyOpen: (trash: string) => `Vaciar ${trash}…`,
			emptyTitle: (trash: string, drive: string) => `¿Vaciar la ${trash} de ${drive}?`,
			emptyText:
				'Se eliminará todo lo que contiene, no solo lo que has movido con Barrendero. No se puede deshacer.',
			emptyMoved: 'Movido ahora con Barrendero',
			emptyAlready: (trash: string) => `Ya estaba en la ${trash}`,
			emptyTotal: 'Se liberarán',
			emptyConfirm: (trash: string) => `Vaciar ${trash}`,
			emptying: (trash: string, size: string) => `Vaciando la ${trash}… · ${size}`,
			emptied: (trash: string, size: string) => `${trash} vaciada: ${size} liberados`,
			emptiedDetail: (free: string) => `Ahora tienes ${free} libres.`,
			emptyPartialTitle: (trash: string, size: string) =>
				`${trash} vaciada en parte: ${size} liberados`,
			emptyPartialLeft: (size: string, trash: string) => `Quedan ${size} en la ${trash}.`,
			emptyPartialItem: (name: string, reason: string) => `${name}: ${reason}.`,
			emptyPartialMore: (count: string) => `Y ${count} más.`,
			/** macOS without Full Disk Access: the Trash is opened in Finder to empty it there. */
			noAccessTitle: (trash: string, fileManager: string) =>
				`Vacía la ${trash} desde ${fileManager}`,
			noAccessText: (trash: string, fileManager: string) =>
				`Sin «Acceso total al disco», Barrendero no puede ver ni vaciar la ${trash} de este disco. Ábrela en ${fileManager} y vacíala allí.`,
			openTrash: (trash: string) => `Abrir la ${trash}`,
			emptyRejectedTitle: (trash: string) => `No se ha vaciado la ${trash}`,
			/** Why the backend refused to empty the Trash (`EmptyTrashError`). */
			emptyRejected: {
				notADrive: () => 'La unidad ya no está conectada. No se ha tocado nada.',
				noTrash: (trash: string) => `Esta unidad no tiene ${trash}. No se ha tocado nada.`,
				noAccess: (trash: string) =>
					`Barrendero no puede leer la ${trash} de este disco. No se ha tocado nada.`,
				notATrash: (trash: string) =>
					`La ${trash} de esta unidad no es una carpeta normal y Barrendero no se arriesga a vaciarla. No se ha tocado nada.`,
				alreadyDeleting: () =>
					'Ya hay un borrado en curso. Espera a que termine y vuelve a intentarlo.',
				failed: (trash: string) => `El sistema no ha vaciado la ${trash}. No se ha tocado nada.`
			},
			usageSummary: (
				used: string,
				trash: string,
				inTrash: string,
				marked: string,
				free: string,
				total: string
			) => `En uso ${used}, en ${trash} ${inTrash}, marcado ${marked}, libre ${free} de ${total}`
		},
		copied: 'Ruta copiada',
		closeNotice: 'Cerrar aviso',
		/** Scanning one folder again (add-folder-rescan, RF-SYN-1). */
		folderRescan: {
			title: (name: string) => `Volviendo a analizar «${name}»`,
			/** Files and size counted so far, already formatted. */
			progress: (files: string, size: string) => `${files} ficheros · ${size}`,
			progressLabel: 'Avance del análisis',
			text: 'Solo se vuelve a leer esta carpeta; el resto del análisis no cambia.',
			cancel: 'Cancelar',
			updated: (name: string) => `Carpeta actualizada: «${name}»`,
			beforeAfter: (before: string, after: string) => `Antes ${before} · ahora ${after}`,
			gone: (name: string) => `Ya no estaba: «${name}»`,
			goneText: 'Se ha quitado del análisis.',
			/** Read by the screen reader when marks inside the folder leave the cart. */
			unmarked: (n: number) =>
				n === 1
					? 'Se ha quitado 1 marca de dentro de la carpeta.'
					: `Se han quitado ${n} marcas de dentro de la carpeta.`,
			errors: {
				busy: 'No se puede volver a analizar ahora',
				busyText: 'Hay otra operación en curso. Inténtalo cuando termine.',
				notAFolder: 'Ya no es una carpeta',
				notAFolderText: (name: string) =>
					`Donde estaba «${name}» ahora hay otra cosa. Vuelve a analizar la carpeta que la contiene.`,
				failed: 'No se ha podido volver a analizar la carpeta'
			}
		},
		/** The scan no longer matches the drive (add-folder-rescan, RF-SYN-2). */
		drift: {
			title: 'El disco ha cambiado desde el análisis',
			/** `size` already formatted. */
			more: (size: string) =>
				`Hay ${size} más en uso que cuando se analizó. Reanaliza la unidad para verlo al día.`,
			less: (size: string) =>
				`Hay ${size} menos en uso que cuando se analizó. Reanaliza la unidad para verlo al día.`,
			close: 'Cerrar'
		},
		/** Why «Mostrar en…» or «Copiar ruta» failed. */
		actionErrors: {
			pathGone: 'Ya no está en el disco',
			pathGoneText: (name: string) => `«${name}» se ha movido o borrado desde el análisis.`,
			noSuchNode: 'Esa carpeta no está en el análisis.',
			failed: 'No se pudo completar la acción'
		},
		loading: 'Cargando el análisis',
		noneTitle: 'No hay ningún análisis abierto',
		noneText: 'Vuelve a Unidades y analiza una unidad.',
		errorTitle: 'No se pudo abrir el análisis',
		treeErrors: {
			scanNotOpen: 'El análisis ya no está abierto.',
			noSuchNode: 'Esa carpeta no está en el análisis.',
			invalidDepth: 'La profundidad pedida no es válida.',
			invalidFraction: 'El tamaño mínimo de bloque pedido no es válido.',
			notAFolder: 'Solo se puede entrar en carpetas.',
			invalidLimit: 'No se pudo leer el contenido de la carpeta.'
		}
	},
	/** Settings (add-language-setting): a dialog over any screen. */
	settings: {
		/** Title of the dialog and accessible name of the gear that opens it. */
		title: 'Ajustes',
		general: 'General',
		language: 'Idioma',
		languageHint: 'Se aplica al momento en toda la app.',
		/** «Igual que el sistema (Español)»: `name` is the endonym of the system's language. */
		languageSystem: (name: string) => `Igual que el sistema (${name})`,
		/** Each language in its own language, whatever the active one (endonyms). */
		languageName: { es: 'Español', en: 'English' },
		/** The language inside a sentence of the active one. */
		languageInText: { es: 'español', en: 'inglés' },
		saveFailedTitle: 'No se ha podido guardar la elección',
		/** The language now and the one Barrendero will open in next time, as `languageInText`. */
		saveFailedNext: (now: string, next: string) =>
			`Barrendero seguirá en ${now} hasta que lo cierres y volverá a abrirse en ${next}.`,
		/** Same language now and next time, but the choice itself is not remembered. */
		saveFailedSame: 'Se aplica ahora, pero no se recordará al volver a abrir Barrendero.',
		/** add-light-theme: the appearance, under «Idioma». */
		appearance: 'Apariencia',
		/** `os` is `os.name`: macOS or Windows. */
		appearanceHint: (os: string) => `«Igual que el sistema» sigue el modo claro u oscuro de ${os}.`,
		appearanceName: { system: 'Igual que el sistema', light: 'Claro', dark: 'Oscuro' }
	},
	/**
	 * add-ai-folder-explain: «¿Qué es esto?» with the user's Claude Code, and the
	 * «Inteligencia Artificial» section of Settings. Claude's own texts (summary, reasons) come
	 * from the backend in the language they were asked in; these are the app's.
	 */
	ai: {
		section: 'Inteligencia Artificial',
		use: 'Usar Claude',
		useHint:
			'Envía a Claude, con tu Claude Code, los nombres y tamaños de las carpetas que elijas; nunca el contenido de los ficheros. Hace falta Claude Code con una suscripción de Claude.',
		checking: 'Comprobando Claude Code…',
		/** `plan` is what Claude Code says (`max`, `pro`), shown as it comes. */
		ready: (version: string, plan: string | null) =>
			`Claude Code ${version} · sesión iniciada${plan ? ` (${plan.charAt(0).toUpperCase()}${plan.slice(1)})` : ''}`,
		checkAgain: 'Comprobar de nuevo',
		model: 'Modelo',
		modelHint: 'Opus por defecto. Haiku responde antes; Fable es el más capaz.',
		modelName: { fable: 'Fable', opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku' },
		/** How to solve each status or error. `terminal` is «Terminal» or «PowerShell». */
		notInstalledTitle: 'No se encuentra Claude Code',
		notInstalledText: (windows: boolean): string =>
			windows
				? 'Instálalo desde claude.com/claude-code (instalador para Windows) o con npm:'
				: 'Instálalo desde claude.com/claude-code o con npm:',
		installCommand: 'npm install -g @anthropic-ai/claude-code',
		notLoggedInTitle: 'Claude Code no tiene la sesión iniciada',
		notLoggedInText: (terminal: string) =>
			`O la sesión ha caducado. Abre ${terminal}, ejecuta esta orden e inicia sesión con tu suscripción de Claude (escribe /login si no te lo pide):`,
		loginCommand: 'claude',
		unknownTitle: 'No se ha podido comprobar Claude Code',
		unknownText:
			'Claude Code no ha respondido como se esperaba. Comprueba que funciona en una terminal y vuelve a intentarlo.',
		/** The context menu entry and its badge. */
		menu: '¿Qué es esto?',
		menuBadge: 'IA',
		busy: 'Ya hay una consulta en curso',
		/** The dialog. */
		title: (name: string) => `¿Qué es «${name}»?`,
		/** `elapsed` as `formatElapsed` (0:24). */
		asking: (model: string, elapsed: string) => `Preguntando a Claude (${model})… ${elapsed}`,
		askingHint:
			'Claude recibe los nombres y tamaños de esta carpeta, nunca el contenido de los ficheros. Puede tardar un minuto.',
		askingLabel: 'Preguntando a Claude',
		cancel: 'Cancelar',
		/** `model` as `modelLabel`, `ago` as `ago`, `date` the day of the scan («26 nov»). */
		meta: (model: string, ago: string, date: string) =>
			`${model} · ${ago} · sobre el análisis del ${date}`,
		metaNow: (model: string) => `${model} · ahora`,
		ago: {
			now: 'ahora',
			minutes: (n: number) => `hace ${n} min`,
			hours: (n: number) => `hace ${n} h`,
			days: (n: number): string => (n === 1 ? 'hace 1 día' : `hace ${n} días`)
		},
		/** `now` and `before` are sizes. */
		stale: (now: string, before: string) =>
			`La carpeta ha cambiado desde que se preguntó: ahora ${now}, antes ${before}. Puede que las recomendaciones no estén al día.`,
		/** `language` as `settings.languageInText`. */
		otherLanguage: (language: string) => `Este informe está en ${language}.`,
		recommendations: 'Para ahorrar espacio',
		none: 'Claude no ve nada que se pueda liberar en esta carpeta.',
		action: {
			delete: 'Borrar',
			deleteContents: 'Vaciar su contenido',
			review: 'Revisar',
			keep: 'Conservar',
			move: 'Mover a otro disco'
		},
		protected: 'Protegida',
		goTo: 'Ir a esta carpeta en el Explorador',
		dropped: (n: number): string =>
			n === 1
				? 'Se descartó 1 recomendación que no está en el análisis.'
				: `Se descartaron ${n} recomendaciones que no están en el análisis.`,
		opinion:
			'Es la opinión de Claude: revísala antes de borrar. Barrendero no marca ni borra nada por su cuenta.',
		showSent: 'Ver lo que se envió',
		sentHint:
			'Esto es exactamente lo que recibió Claude: nombres, tamaños y recuentos, recortados a las carpetas más grandes. Ningún contenido de ficheros.',
		backToReport: 'Volver al informe',
		askAgain: 'Volver a preguntar',
		close: 'Cerrar',
		retry: 'Reintentar',
		openSettings: 'Abrir Ajustes',
		/** The line of the selection card; `ago` as `ago`. */
		cardLine: (ago: string) => `Informe de Claude · ${ago}`,
		usageLimitTitle: 'Has llegado al límite de uso de tu suscripción',
		usageLimitText:
			'Claude Code no puede responder ahora. Vuelve a intentarlo cuando se renueve tu límite.',
		serviceErrorTitle: 'Claude no ha podido responder',
		serviceErrorText:
			'Ha fallado Claude Code o el servicio. Vuelve a intentarlo dentro de un rato.',
		badResponseTitle: 'La respuesta de Claude no es válida',
		badResponseText:
			'Claude ha respondido sin un informe con la forma esperada. Vuelve a intentarlo o elige otro modelo en Ajustes.',
		timeoutTitle: 'Claude ha tardado demasiado',
		timeoutText:
			'Se ha detenido la consulta. Vuelve a intentarlo o elige un modelo más rápido en Ajustes.',
		otherTitle: 'No se ha podido preguntar a Claude',
		otherText: 'Vuelve a intentarlo.',
		/** «Sugerencias de Claude» in Sugerencias (add-ai-drive-analysis). */
		drive: {
			section: 'Sugerencias de Claude',
			intro:
				'Claude busca lo que las reglas no cubren, con tu Claude Code. Se envían los nombres y tamaños de las carpetas de la unidad y lo que ya sugieren las reglas, nunca el contenido de los ficheros.',
			analyze: 'Analizar la unidad con Claude',
			/** `elapsed` as `formatElapsed` (1:12). */
			analyzing: (model: string, elapsed: string) =>
				`Analizando la unidad con Claude (${model})… ${elapsed}`,
			analyzingLabel: 'Analizando la unidad con Claude',
			analyzingHint: 'Puede tardar unos minutos. Mientras tanto puedes seguir usando la pantalla.',
			/** `model` as `modelLabel`, `ago` as `ago`. */
			meta: (model: string, ago: string) => `${model} · ${ago}`,
			again: 'Volver a analizar con Claude',
			/** `change` is a size; `more`, whether more space is in use now. */
			stale: (change: string, more: boolean) =>
				`La unidad ha cambiado desde el análisis de Claude: hay ${change} ${more ? 'más' : 'menos'} en uso. Puede que las recomendaciones no estén al día.`,
			none: 'Claude no ha encontrado nada más que liberar.',
			/** `rules`: repeated the rules; `gone`: not in the scan. Counts already formatted. */
			dropped: (rules: number, gone: number, rulesText: string, goneText: string): string => {
				const total = rules + gone;
				const head =
					total === 1 ? 'Se descartó 1 recomendación' : `Se descartaron ${total} recomendaciones`;
				if (gone === 0) return `${head} que ya sugieren las reglas.`;
				if (rules === 0) return `${head} que no ${total === 1 ? 'está' : 'están'} en el análisis.`;
				return `${head}: ${rulesText} ya ${rules === 1 ? 'la sugieren' : 'las sugieren'} las reglas y ${goneText} no ${gone === 1 ? 'está' : 'están'} en el análisis.`;
			},
			opinion:
				'Es la opinión de Claude: revísala antes de borrar. Barrendero no selecciona ninguna sugerencia de Claude por su cuenta.',
			protected: 'Protegida: no se puede borrar',
			/** The line of the summary. */
			includes: (n: number, count: string): string =>
				n === 1 ? 'Incluye 1 sugerencia de Claude' : `Incluye ${count} sugerencias de Claude`,
			/** The icon of a Claude row in the confirmation. */
			rowLabel: 'Sugerencia de Claude',
			sentTitle: 'Lo que se envió a Claude'
		}
	}
};

/** The shape every dictionary has. */
export type Messages = typeof es;
