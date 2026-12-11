import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizePokedex, costumeLabel } from './normalize.mjs';

const raw = JSON.parse(readFileSync(new URL('../fixtures/pokedex-sample.json', import.meta.url), 'utf8'));

test('normalizePokedex : espèces, formes (régionales / autres), Zarbi sans entrée espèce, noms, types, Méga / Gigamax', () => {
  const e = normalizePokedex(raw);
  assert.deepEqual(e.map((x) => x.key), ['6', '19', '19-ALOLA', '19-FALL_2019', '19-HALLOWEEN_2017_NOEVOLVE', '201-A', '201-QUESTION_MARK', '201-A-HOLIDAY']);
  assert.deepEqual(e.map((x) => x.formKind), ['base', 'base', 'regional', 'costume', 'costume', 'other', 'other', 'costume']);
  const [charizard, rattata, alola, fall, halloween, unownA, unownQ, unownHoliday] = e;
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

test('normalizePokedex : costumes (champ costume ou forme d’événement sans fiche), noms lisibles, types hérités', () => {
  const e = normalizePokedex(raw);
  const by = Object.fromEntries(e.map((x) => [x.key, x]));
  assert.equal(by['19-ALOLA'].image.endsWith('rat-alola-asset.png'), false, 'la forme régionale garde son image propre');
  const hw = by['19-HALLOWEEN_2017_NOEVOLVE'];
  assert.deepEqual(hw.name, { en: 'Rattata (Halloween 2017)', fr: 'Rattata (Halloween 2017)' });
  assert.equal(hw.image, 'rat-hw.png', 'version mâle, pas la femelle');
  assert.equal(hw.shinyImage, 'rat-hw.s.png');
  assert.deepEqual(hw.types, ['normal']);
  assert.equal(hw.mega, false);
  assert.equal(hw.gmax, false);
  assert.deepEqual(by['19-FALL_2019'].name, { en: 'Rattata (Fall 2019)', fr: 'Rattata (Automne 2019)' });
  assert.equal(by['19-GIGANTAMAX'], undefined, 'Gigamax est une case, pas un costume');
  assert.deepEqual(by['201-A-HOLIDAY'].name, { en: 'Unown (A) (Holiday)', fr: 'Zarbi (A) (Fêtes)' });
  assert.equal(by['201-A-HOLIDAY'].image, 'costume.png');
  assert.deepEqual(costumeLabel('FLYING_5TH_ANNIV'), { en: 'Flying 5th anniversary', fr: 'Volant 5ᵉ anniversaire' });
  assert.deepEqual(costumeLabel('ONE_YEAR_ANNIVERSARY'), { en: '1st Anniversary', fr: '1er anniversaire' });
});
