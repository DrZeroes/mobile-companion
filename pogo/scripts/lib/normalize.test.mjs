import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizePokedex } from './normalize.mjs';

const raw = JSON.parse(readFileSync(new URL('../fixtures/pokedex-sample.json', import.meta.url), 'utf8'));

test('normalizePokedex : espèces, formes (régionales / autres), Zarbi sans entrée espèce, noms, types, Méga / Gigamax', () => {
  const e = normalizePokedex(raw);
  assert.deepEqual(e.map((x) => x.key), ['6', '19', '19-ALOLA', '201-A', '201-QUESTION_MARK']);
  assert.deepEqual(e.map((x) => x.formKind), ['base', 'base', 'regional', 'other', 'other']);
  const [charizard, rattata, alola, unownA, unownQ] = e;
  assert.deepEqual(charizard.name, { en: 'Charizard', fr: 'Dracaufeu' });
  assert.deepEqual(charizard.types, ['fire', 'flying']);
  assert.equal(charizard.mega, true);
  assert.equal(charizard.gmax, true);
  assert.equal(charizard.gen, 1);
  assert.equal(charizard.form, null);
  assert.match(charizard.image, /pm6\.icon\.png$/);
  assert.match(charizard.shinyImage, /pm6\.s\.icon\.png$/);
  assert.equal(rattata.mega, false);
  assert.equal(alola.form, 'ALOLA');
  assert.equal(alola.name.fr, 'Rattata d\'Alola');
  assert.deepEqual(alola.types, ['dark', 'normal']);
  assert.deepEqual(unownA.name, { en: 'Unown (A)', fr: 'Zarbi (A)' });
  assert.match(unownA.image, /pm201\.fUNOWN_A\.icon\.png$/, 'image tirée de assetForms, sans le costume');
  assert.deepEqual(unownQ.name, { en: 'Unown (Question mark)', fr: 'Zarbi (Question mark)' });
  assert.equal(unownA.dex, 201);
});
