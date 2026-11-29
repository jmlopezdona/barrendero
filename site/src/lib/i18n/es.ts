/**
 * Spanish texts of the public website (add-public-site, D3). This dictionary defines the shape of
 * `Messages`: en.ts must have exactly the same keys, or svelte-check fails. Tone and glossary of
 * docs/04-diseno-ui.md §2.9; the names of screens and buttons are written exactly as in the app.
 */
export const es = {
	lang: 'es',
	locale: 'es_ES',
	meta: {
		title: 'Barrendero · Descubre qué se come el espacio de tu disco y límpialo sin miedo',
		description:
			'App de escritorio gratuita y libre para macOS y Windows 11 que muestra qué carpetas ocupan cada disco, como un treemap o un icicle, y te deja borrarlas con seguridad.',
		ogAlt:
			'El Explorador de Barrendero con el disco como un treemap de carpetas coloreadas por tipo'
	},
	nav: {
		skip: 'Saltar al contenido',
		home: 'Barrendero, inicio',
		label: 'Secciones',
		features: 'Funciones',
		install: 'Instalar',
		privacy: 'Privacidad',
		github: 'GitHub',
		githubLabel: 'Código de Barrendero en GitHub',
		language: 'Idioma',
		otherLanguage: 'Read in English',
		themeToLight: 'Cambiar al tema claro',
		themeToDark: 'Cambiar al tema oscuro'
	},
	hero: {
		eyebrow: 'Gratis y de código abierto · macOS y Windows 11',
		title: 'Descubre qué se come el espacio de tu disco y límpialo sin miedo.',
		lead: 'Barrendero analiza una unidad en segundos y te enseña, carpeta a carpeta, dónde está cada gigabyte. Marcas lo que sobra, ves cuánto liberarías y lo borras desde la propia vista, sin volver a analizar el disco.',
		coffee: 'Es gratis. Si te resulta útil, invítame a un café'
	},
	downloads: {
		label: 'Descargas',
		macos: 'Descargar para macOS',
		windows: 'Descargar para Windows',
		soonMacos: 'macOS · Próximamente',
		soonWindows: 'Windows · Próximamente',
		unavailable: 'Todavía no disponible',
		version: 'Versión {version}',
		beta: 'beta',
		macosNote: 'macOS 13 o posterior · Apple Silicon e Intel',
		windowsNote: 'Windows 11 · x64',
		allReleases: 'Todas las versiones',
		betaNote: 'Es una beta: funciona, pero quedan comprobaciones antes de la 1.0.'
	},
	shots: {
		explorer:
			'El Explorador de Barrendero: el disco como un treemap de carpetas coloreadas por tipo, con la lista de lo que hay dentro y la barra «Para borrar».',
		icicle:
			'La misma unidad como un icicle: cada fila es un nivel de carpetas y el ancho de cada bloque es lo que ocupa.',
		delete:
			'El diálogo «Revisar y borrar…» con las rutas completas de las carpetas marcadas y la Papelera elegida.',
		suggestions:
			'La pantalla Sugerencias con las cachés y los temporales encontrados, agrupados y con lo que liberarías.',
		ai: 'El informe de «¿Qué es esto?» de Claude sobre una carpeta: qué contiene y si se puede borrar.',
		drives: 'La pantalla Unidades en Windows 11 con el espacio usado y libre de cada disco.'
	},
	features: {
		kicker: 'Funciones',
		title: 'Todo lo que necesitas para recuperar espacio',
		items: [
			{
				icon: 'map',
				title: 'Treemap e icicle',
				text: 'El disco como un mapa de carpetas coloreadas por tipo: sistema, documentos, cachés, desarrollo, multimedia y aplicaciones.'
			},
			{
				icon: 'gauge',
				title: 'Análisis rápido',
				text: 'Recorre la unidad en paralelo, con progreso real y las carpetas más grandes en vivo, sin duplicar hardlinks ni cruzar volúmenes.'
			},
			{
				icon: 'trash',
				title: 'Borrado seguro',
				text: 'Marcas, revisas y confirmas. Por defecto, a la Papelera y con Deshacer.'
			},
			{
				icon: 'lock',
				title: 'Carpetas protegidas',
				text: 'Las del sistema y tu carpeta personal no se pueden borrar, y la app lo vuelve a comprobar antes de cada borrado.'
			},
			{
				icon: 'sparkles',
				title: 'Sugerencias de limpieza',
				text: 'Reglas fijas para lo que suele acumular basura: DerivedData, node_modules, cachés y temporales.'
			},
			{
				icon: 'save',
				title: 'Análisis guardados',
				text: 'El último análisis de cada unidad se abre al instante, y puedes volver a analizar solo una carpeta.'
			},
			{
				icon: 'bot',
				title: 'IA opcional',
				text: '«¿Qué es esto?» explica una carpeta con tu propio Claude Code. Solo si la activas.'
			},
			{
				icon: 'languages',
				title: 'En tu idioma y tu tema',
				text: 'Español e inglés, tema claro u oscuro, y todo se maneja también con el teclado.'
			}
		]
	},
	explorer: {
		kicker: 'Explorador',
		title: 'Todo el disco de un vistazo',
		text: 'Cada bloque es una carpeta y su tamaño es lo que ocupa. Cambia entre treemap e icicle cuando quieras: la selección y lo que hayas marcado se mantienen. Al lado, la lista de lo que hay dentro, ordenada por tamaño.',
		points: [
			'Coloreado por tipo de contenido',
			'Los ficheros de 1 GB o más tienen su propio bloque',
			'Teclado, lector de pantalla y tooltip con cada carpeta'
		]
	},
	deletion: {
		kicker: 'Borrado seguro',
		title: 'Borra sabiendo lo que borras',
		text: 'Marca carpetas con la casilla, el menú o la barra espaciadora. La barra «Para borrar» suma lo marcado y la de la unidad te dice cuánto quedará libre. «Revisar y borrar…» te enseña las rutas completas antes de confirmar.',
		points: [
			'A la Papelera por defecto, con Deshacer',
			'El borrado definitivo es siempre una elección explícita',
			'Los tamaños se recalculan al momento, sin volver a analizar'
		]
	},
	warning: {
		title: 'Barrendero borra ficheros de tu disco',
		text: 'Por eso lo hace con cuidado: por defecto los manda a la Papelera, con Deshacer; pide confirmación antes de cada borrado y protege las carpetas del sistema y tu carpeta personal. Aun así, el borrado definitivo no se puede deshacer y la app se distribuye sin ninguna garantía. Revisa lo que marcas.'
	},
	suggestions: {
		kicker: 'Sugerencias',
		title: 'Lo que suele sobrar, ya encontrado',
		text: 'Reglas fijas detectan cachés de desarrollo, node_modules con su package.json al lado, DerivedData, logs y temporales. Cada sugerencia dice si es segura o si conviene revisarla, y qué dejó fuera por estar protegido o sin permiso.',
		points: [
			'Seguro: se regenera solo',
			'Revisar: mira antes de borrar',
			'Se borran con la misma confirmación de siempre'
		]
	},
	ai: {
		kicker: 'IA opcional',
		title: 'Pregúntale a Claude qué es una carpeta',
		text: 'Con la IA activada en Ajustes, «¿Qué es esto?» explica una carpeta y «Analizar la unidad con Claude» busca lo que las reglas no cubren. Usa tu propio {claude} con tu suscripción: Barrendero no pide ningún token.',
		claude: 'Claude Code',
		points: [
			'Desactivada por defecto',
			'Envía nombres y tamaños de carpetas, nunca el contenido de los ficheros',
			'Nunca marca ni borra nada: las sugerencias de Claude nunca vienen seleccionadas'
		]
	},
	platforms: {
		kicker: 'macOS y Windows 11',
		title: 'Igual en el Mac y en el PC',
		text: 'Una sola app con el mismo comportamiento en los dos sistemas: la Papelera o la Papelera de reciclaje, Mostrar en Finder o Mostrar en el Explorador, y los atajos de cada uno.'
	},
	install: {
		kicker: 'Instalar',
		title: 'Instálalo en un minuto',
		intro:
			'Los instaladores todavía no están firmados, así que el sistema avisa la primera vez. Es normal; así se abre:',
		macos: {
			title: 'macOS 13 o posterior',
			subtitle: 'Apple Silicon o Intel',
			steps: [
				'Abre el .dmg y arrastra Barrendero a Aplicaciones.',
				'Al abrir la app, macOS dice que no puede comprobar si tiene software malicioso: pulsa Aceptar.',
				'Ve a Ajustes del Sistema › Privacidad y seguridad y, abajo, pulsa «Abrir igualmente» junto a «Se ha bloqueado Barrendero».'
			],
			note: 'Para analizar todo el disco, concede «Acceso total al disco» cuando la app te lo proponga.'
		},
		windows: {
			title: 'Windows 11',
			subtitle: 'x64',
			steps: [
				'Ejecuta el instalador .exe: instala solo para tu usuario, sin pedir administrador.',
				'Si SmartScreen dice «Windows protegió su PC», pulsa «Más información» y después «Ejecutar de todas formas».'
			],
			note: 'Para leer las carpetas del sistema, Barrendero te ofrecerá «Ejecutar como administrador».'
		},
		checksums: {
			title: 'Comprueba la descarga',
			text: 'Cada versión trae sus sumas SHA-256. En macOS:',
			windows: 'En PowerShell, y compáralo con la línea de SHA256SUMS-windows.txt:',
			macosCommand: 'shasum -a 256 -c SHA256SUMS-macos.txt',
			windowsCommand: 'Get-FileHash <fichero>'
		},
		updates:
			'La app no se actualiza sola: para una versión nueva, instala el nuevo instalador encima.'
	},
	privacy: {
		kicker: 'Privacidad',
		title: 'Tu disco se queda en tu equipo',
		items: [
			{
				title: 'Sin telemetría ni cuentas',
				text: 'Barrendero no envía nada a ningún sitio. Los análisis se guardan solo en tu equipo.'
			},
			{
				title: 'La IA, solo si la activas',
				text: 'Y entonces solo envía a Claude, a través de tu Claude Code, nombres y tamaños de carpetas.'
			},
			{
				title: 'Esta web tampoco te sigue',
				text: 'Sin analítica, sin cookies y sin peticiones a otros sitios. Solo recuerda en tu navegador el idioma que elijas.'
			}
		]
	},
	closing: {
		title: 'Libre, gratis y hecho con cuidado',
		coffeeTitle: '¿Te ha sido útil?',
		coffeeText:
			'Barrendero es gratis y lo hago en mi tiempo libre. Si te ha ahorrado espacio (o un rato), puedes invitarme a un café: se agradece, aunque no compromete soporte ni nuevas funciones.',
		coffeeButton: 'Invitar a un café',
		text: 'Barrendero es software libre: el código está en GitHub, cada cambio pasa sus pruebas en macOS y en Windows 11, y puedes ver exactamente qué hace con tus ficheros.'
	},
	footer: {
		tagline: 'Descubre qué se come el espacio de tu disco y límpialo sin miedo.',
		license: 'Software libre bajo la licencia GPL-3.0, sin ninguna garantía.',
		linksLabel: 'Enlaces del proyecto',
		code: 'Código',
		issues: 'Fallos e ideas',
		licenseLink: 'Licencia GPL-3.0',
		security: 'Seguridad',
		notices: 'Avisos de terceros',
		coffee: 'Invitar a un café',
		credits:
			'Créditos: tipografías Inter y JetBrains Mono (SIL Open Font License 1.1) e iconos de Lucide (licencia ISC).',
		copyright: '© 2026 Jose Manuel Lopez Doña'
	},
	notFound: {
		title: 'Esta página no existe',
		text: 'Puede que el enlace esté mal o que la página se haya movido.',
		back: 'Volver al inicio'
	}
};

export type Messages = typeof es;
