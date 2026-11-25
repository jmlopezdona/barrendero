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
	results: {
		complete: 'Análisis completo',
		partial: 'Resultados parciales',
		completeText: 'El explorador de carpetas llegará en una próxima versión.',
		partialText:
			'El análisis se detuvo antes de terminar: los tamaños cuentan solo lo recorrido. El explorador de carpetas llegará en una próxima versión.',
		summary: 'Resumen del análisis',
		totalSize: 'Tamaño total',
		unreadable: 'Sin permiso de lectura',
		noneTitle: 'No hay ningún análisis abierto',
		noneText: 'Vuelve a Unidades y analiza una unidad.'
	}
};

/** The shape every dictionary has. */
export type Messages = typeof es;
