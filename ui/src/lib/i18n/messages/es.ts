// Spanish texts of the interface (add-i18n-foundation, D1). This file defines the shape of every
// dictionary: `en.ts` must have the same keys and signatures. Functions receive data already
// formatted (sizes, counts) or a number when the text has a plural. Glossary and tone:
// docs/04-diseno-ui.md §2.9.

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
		showInFileManager: { macos: 'Mostrar en Finder', windows: 'Mostrar en el Explorador' }
	},
	drives: {
		subtitle: 'Elige una unidad para ver qué carpetas ocupan el espacio',
		footnote:
			'Los porcentajes vienen del sistema de ficheros y se muestran al instante; el análisis de carpetas empieza solo cuando pulsas «Analizar».',
		analyze: 'Analizar',
		analyzeDrive: (name: string) => `Analizar ${name}`,
		notScanned: 'Sin analizar',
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
			macos: 'Su tamaño no se cuenta. Suelen ser cachés del sistema protegidas por SIP.',
			windows: 'Su tamaño no se cuenta. Suelen ser carpetas del sistema o de otros usuarios.'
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
		map: 'Mapa de carpetas',
		hint: 'Clic: entrar · clic derecho: acciones · Espacio: marcar',
		/** «78,0 % del disco · Sistema». */
		share: (percent: string, kind: string) => `${percent} del disco · ${kind}`,
		selection: 'Selección',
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
			spaceKey: 'Espacio'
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
		copied: 'Ruta copiada',
		closeNotice: 'Cerrar aviso',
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
	}
};

/** The shape every dictionary has. */
export type Messages = typeof es;
