// Texts of the Analizando screen that depend on the OS or on a count (add-scan-progress). Pure.

import { formatCount } from '#lib/format/number.ts';
import type { ScanProblem } from './progress.ts';

/** «37 carpetas sin permiso de lectura», «1 carpeta sin permiso de lectura». */
export function unreadableTitle(count: number): string {
	return count === 1
		? '1 carpeta sin permiso de lectura'
		: `${formatCount(count)} carpetas sin permiso de lectura`;
}

export function unreadableText(windows: boolean): string {
	return windows
		? 'Su tamaño no se cuenta. Suelen ser carpetas del sistema o de otros usuarios.'
		: 'Su tamaño no se cuenta. Suelen ser cachés del sistema protegidas por SIP.';
}

/** The notice of what is not walked (RF-SCN-5), per OS. */
export function skippedNotice(windows: boolean): { title: string; text: string } {
	return windows
		? {
				title: 'No se siguen enlaces ni otras unidades',
				text: 'Las unidades montadas en carpetas, los enlaces simbólicos y las uniones no se recorren.'
			}
		: {
				title: 'Se omiten otros volúmenes',
				text: '/Volumes y los firmlinks de APFS no se recorren dos veces.'
			};
}

/** Title and text of the error state. */
export function problemTexts(problem: ScanProblem, drive: string): { title: string; text: string } {
	switch (problem.reason) {
		case 'unmounted':
			return {
				title: `Se ha desconectado «${drive}»`,
				text: 'El análisis no se puede completar porque la unidad ya no está conectada. Vuelve a conectarla y analízala de nuevo.'
			};
		case 'rejected':
			return { title: `No se pudo analizar «${drive}»`, text: `${problem.message}.` };
		default:
			return {
				title: `No se pudo analizar «${drive}»`,
				text: 'No se puede leer la carpeta de la unidad.'
			};
	}
}
