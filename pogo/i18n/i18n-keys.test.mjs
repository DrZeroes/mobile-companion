import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { mergeDicts } from '../../shared/i18n.mjs';
import { FLAGS } from '../js/collection.mjs';
import { GENS, TYPES, FORM_KINDS, SORTS, RELEASES, STATUSES } from '../js/dex-view.mjs';

const read = async (u) => JSON.parse(await readFile(u, 'utf8'));
const en = await read(new URL('./en.json', import.meta.url));
const fr = await read(new URL('./fr.json', import.meta.url));
const shared = {
  en: await read(new URL('../../shared/i18n/en.json', import.meta.url)),
  fr: await read(new URL('../../shared/i18n/fr.json', import.meta.url)),
};
const merged = mergeDicts(shared, { en, fr });
const missing = (keys) => ['en', 'fr'].flatMap((l) => keys.filter((k) => !(k in merged[l])).map((k) => `${l}:${k}`));

test('parité EN/FR, pas de valeur vide', () => {
  assert.deepEqual(Object.keys(fr).sort(), Object.keys(en).sort());
  for (const d of [en, fr]) for (const [k, v] of Object.entries(d)) assert.ok(v, `${k} vide`);
});
test('clés dynamiques', () => {
  assert.deepEqual(missing([
    ...FLAGS.map((f) => `flag.${f}`), ...GENS.map((g) => `gen.${g}`), ...TYPES.map((x) => `type.${x}`),
    ...FORM_KINDS.map((k) => `form.${k}`), ...SORTS.map((s) => `sort.${s}`),
    ...['gen', 'type', 'form', 'missing'].map((f) => `facet.${f}`),
    ...['dex', 'stats', 'about'].map((v) => `nav.${v}`),
    ...STATUSES.map((x) => `status.${x}`), ...RELEASES.map((x) => `release.${x}`), 'facet.release',
  ]), []);
});
