// @ts-check
// Tests of the npm license check (prepare-public-release, D3). Run with `node --test scripts/`
// (part of `pnpm test`).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseAllowList, satisfies, violations } from './licenses.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ALLOW = ['MIT', 'Apache-2.0', 'ISC'];

/** @param {string} name */
const pkg = (name) => ({ name, versions: ['1.0.0'] });

describe('parseAllowList', () => {
	it('reads the allow list of [licenses] in deny.toml', () => {
		const allow = parseAllowList(readFileSync(resolve(ROOT, 'deny.toml'), 'utf8'));
		assert.ok(allow.includes('MIT'));
		assert.ok(allow.includes('Apache-2.0 WITH LLVM-exception'));
		assert.ok(!allow.includes('GPL-2.0-only'));
	});

	it('ignores other tables and fails without a list', () => {
		const toml =
			'[sources]\nallow = ["x"]\n[licenses]\nversion = 2\nallow = [\n "MIT",\n]\n[bans]\n';
		assert.deepEqual(parseAllowList(toml), ['MIT']);
		assert.throws(() => parseAllowList('[licenses]\nversion = 2\n'));
	});
});

describe('satisfies', () => {
	const allowed = (/** @type {string} */ id) => ALLOW.includes(id);

	it('accepts an allowed license and refuses another', () => {
		assert.ok(satisfies('MIT', allowed));
		assert.ok(!satisfies('GPL-2.0-only', allowed));
		assert.ok(!satisfies('', allowed));
	});

	it('accepts an OR with one allowed alternative', () => {
		assert.ok(satisfies('Apache-2.0 OR MIT', allowed));
		assert.ok(satisfies('(SSPL-1.0 OR MIT)', allowed));
		assert.ok(!satisfies('SSPL-1.0 OR BUSL-1.1', allowed));
	});

	it('needs every part of an AND', () => {
		assert.ok(satisfies('MIT AND ISC', allowed));
		assert.ok(!satisfies('MIT AND CC-BY-NC-4.0', allowed));
		assert.ok(satisfies('(MIT OR SSPL-1.0) AND ISC', allowed));
		assert.ok(satisfies('(MIT) AND (ISC)', allowed));
		assert.ok(!satisfies('(MIT) AND (SSPL-1.0)', allowed));
	});
});

describe('violations', () => {
	it('lists the packages with a license not allowed, by name', () => {
		const listing = {
			MIT: [pkg('b'), pkg('a')],
			'Apache-2.0 OR MIT': [pkg('c')],
			'GPL-2.0-only': [pkg('z')],
			Unknown: [pkg('y')]
		};
		assert.deepEqual(violations(listing, ALLOW), [
			{ name: 'y', version: '1.0.0', license: 'Unknown' },
			{ name: 'z', version: '1.0.0', license: 'GPL-2.0-only' }
		]);
	});

	it('allows the extra licenses only for their packages', () => {
		const listing = {
			'OFL-1.1': [pkg('@fontsource-variable/inter'), pkg('some-font')],
			'BlueOak-1.0.0': [pkg('minimatch')]
		};
		assert.deepEqual(violations(listing, ALLOW), [
			{ name: 'some-font', version: '1.0.0', license: 'OFL-1.1' }
		]);
	});
});
