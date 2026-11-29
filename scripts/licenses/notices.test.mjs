// @ts-check
// Tests of the pure logic of THIRD-PARTY-NOTICES.md (add-third-party-notices, D1 and D3). Run with
// `pnpm test:scripts` (part of `pnpm test`).

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { composeNotices, normalize, packageOf, pickLicenseFile } from './notices.mjs';

const STORE = '/repo/node_modules/.pnpm';

describe('packageOf', () => {
	it('finds a package without a scope in a pnpm path', () => {
		assert.deepEqual(packageOf(`${STORE}/svelte@5.59.1_x@1.0.0/node_modules/svelte/src/index.js`), {
			name: 'svelte',
			dir: `${STORE}/svelte@5.59.1_x@1.0.0/node_modules/svelte`
		});
	});

	it('finds a scoped package and ignores the query and the \\0 of Vite ids', () => {
		const dir = `${STORE}/@fontsource-variable+inter@5.3.0/node_modules/@fontsource-variable/inter`;
		assert.deepEqual(packageOf(`\0${dir}/files/inter.woff2?url`), {
			name: '@fontsource-variable/inter',
			dir
		});
	});

	it('takes the last node_modules and accepts Windows separators', () => {
		assert.deepEqual(packageOf('C:\\repo\\node_modules\\.pnpm\\a@1.0.0\\node_modules\\a\\i.js'), {
			name: 'a',
			dir: 'C:/repo/node_modules/.pnpm/a@1.0.0/node_modules/a'
		});
	});

	it('is null for our own code and for incomplete paths', () => {
		assert.equal(packageOf('/repo/ui/src/lib/format/size.ts'), null);
		assert.equal(packageOf('/repo/node_modules/@scope'), null);
		assert.equal(packageOf('/repo/node_modules/'), null);
	});
});

describe('pickLicenseFile', () => {
	it('finds LICENSE.md and license whatever the case', () => {
		assert.equal(pickLicenseFile(['package.json', 'LICENSE.md', 'README.md']), 'LICENSE.md');
		assert.equal(pickLicenseFile(['index.js', 'license']), 'license');
	});

	it('prefers LICENSE to COPYING and OFL, and the shortest name, in any listing order', () => {
		const names = ['OFL.txt', 'COPYING', 'LICENSE-MIT', 'LICENSE'];
		assert.equal(pickLicenseFile(names), 'LICENSE');
		assert.equal(pickLicenseFile([...names].reverse()), 'LICENSE');
		assert.equal(pickLicenseFile(['OFL.txt', 'COPYING']), 'COPYING');
		assert.equal(pickLicenseFile(['LICENCE', 'OFL']), 'LICENCE');
	});

	it('is null without a license file, and ignores names that only start like one', () => {
		assert.equal(pickLicenseFile(['package.json', 'licensee.js', 'README.md']), null);
		assert.equal(pickLicenseFile([]), null);
	});
});

describe('composeNotices', () => {
	const rust = '## Rust\r\n\r\n### MIT License   \r\n\r\n- `a` 1.0.0\r\n\r\n\r\n';
	const pkg = (/** @type {string} */ name, version = '1.0.0', standard = false) => ({
		name,
		version,
		license: 'MIT',
		text: `Copyright ${name}\n`,
		standard
	});

	it('has the header, the Rust section and each UI package with its license text', () => {
		const md = composeNotices({ rust, ui: [pkg('svelte')] });
		assert.ok(md.startsWith('# Avisos de terceros\n'));
		assert.ok(md.includes('GPL-3.0-only (ver [LICENSE](LICENSE))'));
		assert.ok(md.includes('\n## Rust\n\n### MIT License\n\n- `a` 1.0.0\n\n## Interfaz\n'));
		assert.ok(
			md.includes('### svelte 1.0.0\n\nLicencia: MIT.\n\n````text\nCopyright svelte\n````\n')
		);
		assert.ok(!md.includes('\r'));
		assert.ok(md.endsWith('````\n'));
	});

	it('says when the text is the standard one because the package has no file', () => {
		const md = composeNotices({ rust, ui: [pkg('no-file', '2.0.0', true)] });
		assert.ok(
			md.includes(
				'Licencia: MIT.\n\nEl paquete no incluye fichero de licencia; este es el texto estándar de MIT.\n'
			)
		);
		assert.ok(!composeNotices({ rust, ui: [pkg('a')] }).includes('texto estándar'));
	});

	it('orders the packages by name and version whatever the input order', () => {
		const ui = [pkg('svelte'), pkg('@tauri-apps/api', '2.0.0'), pkg('@tauri-apps/api', '1.0.0')];
		const md = composeNotices({ rust, ui });
		assert.equal(md, composeNotices({ rust, ui: [...ui].reverse() }));
		const order = [...md.matchAll(/^### (\S+ \S+)$/gm)].map((m) => m[1]).slice(1);
		assert.deepEqual(order, ['@tauri-apps/api 1.0.0', '@tauri-apps/api 2.0.0', 'svelte 1.0.0']);
	});

	it('uses a longer fence when the text has backticks', () => {
		const md = composeNotices({ rust, ui: [{ ...pkg('a'), text: 'x ````` y' }] });
		assert.ok(md.includes('``````text\nx ````` y\n``````\n'));
	});
});

describe('normalize', () => {
	it('leaves LF ends, no trailing spaces and no blank lines around', () => {
		assert.equal(normalize('\n\r\n  MIT  \r\nline\r\r\n\n'), '  MIT\nline');
	});
});
