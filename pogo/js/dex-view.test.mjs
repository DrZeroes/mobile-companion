import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterEntries, sortEntries, applicableFlags, progress, GENS, TYPES } from './dex-view.mjs';

const E = (key, dex, gen, fr, en, types, extra = {}) => ({ key, dex, gen, form: null, formKind: 'base', name: { fr, en }, types, mega: false, gmax: false, ...extra });
const entries = [
  E('1', 1, 1, 'Bulbizarre', 'Bulbasaur', ['grass', 'poison']),
  E('6', 6, 1, 'Dracaufeu', 'Charizard', ['fire', 'flying'], { mega: true, gmax: true }),
  E('19-ALOLA', 19, 1, 'Rattata d\'Alola', 'Alolan Rattata', ['dark', 'normal'], { form: 'ALOLA', formKind: 'regional' }),
  E('152', 152, 2, 'Germignon', 'Chikorita', ['grass']),
  E('201-A', 201, 2, 'Zarbi (A)', 'Unown (A)', ['psychic'], { form: 'A', formKind: 'other' }),
];
const dex = { 1: { caught: true, shiny: true }, 6: { caught: true }, 152: { caught: true, lucky: true } };
const keys = (l) => l.map((e) => e.key);

test('constantes', () => {
  assert.deepEqual(GENS, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(TYPES.length, 18);
});
test('filterEntries : statut, recherche (FR, EN, n°), génération, type, forme, « il me manque »', () => {
  assert.deepEqual(keys(filterEntries(entries, dex, { status: 'caught' })), ['1', '6', '152']);
  assert.deepEqual(keys(filterEntries(entries, dex, { status: 'missing' })), ['19-ALOLA', '201-A']);
  assert.deepEqual(keys(filterEntries(entries, dex, { query: 'drac' })), ['6']);
  assert.deepEqual(keys(filterEntries(entries, dex, { query: 'chari' })), ['6']);
  assert.deepEqual(keys(filterEntries(entries, dex, { query: '#152' })), ['152']);
  assert.deepEqual(keys(filterEntries(entries, dex, { query: '19' })), ['19-ALOLA']);
  assert.deepEqual(keys(filterEntries(entries, dex, { gens: [2] })), ['152', '201-A']);
  assert.deepEqual(keys(filterEntries(entries, dex, { types: ['grass', 'fire'] })), ['1', '6', '152']);
  assert.deepEqual(keys(filterEntries(entries, dex, { formKinds: ['regional', 'other'] })), ['19-ALOLA', '201-A']);
  assert.deepEqual(keys(filterEntries(entries, dex, { missing: ['shiny'] })), ['6', '19-ALOLA', '152', '201-A']);
  assert.deepEqual(keys(filterEntries(entries, dex, { missing: ['mega'] })), ['6'], 'Méga : seulement les espèces concernées');
});
test('sortEntries : n° ou nom, dans les deux sens', () => {
  assert.deepEqual(keys(sortEntries(entries, 'dex-desc', 'fr')), ['201-A', '152', '19-ALOLA', '6', '1']);
  assert.deepEqual(keys(sortEntries(entries, 'name-asc', 'fr')), ['1', '6', '152', '19-ALOLA', '201-A']);
  assert.deepEqual(keys(sortEntries(entries, 'name-asc', 'en')).slice(0, 2), ['19-ALOLA', '1']);
});
test('applicableFlags / progress', () => {
  assert.deepEqual(applicableFlags(entries[0]), ['caught', 'shiny', 'lucky', 'shadow', 'purified', 'hundo', 'dynamax', 'dupe']);
  assert.equal(applicableFlags(entries[1]).length, 10);
  assert.deepEqual(progress(entries, dex, 'caught'), { owned: 3, total: 5 });
  assert.deepEqual(progress(entries, dex, 'mega'), { owned: 0, total: 1 });
});

const R = (rel) => ({ released: '2016-07-06', shiny: null, shadow: null, dynamax: null, gmax: null, ...rel });
test('applicableFlags : cases masquées selon les sorties (rel), sauf si déjà cochées', () => {
  const pika = E('25', 25, 1, 'Pikachu', 'Pikachu', ['electric'], { rel: R({ shiny: '2017-08-09', dynamax: '2026-03-09' }) });
  assert.deepEqual(applicableFlags(pika), ['caught', 'shiny', 'lucky', 'hundo', 'dynamax', 'dupe'], 'pas d’obscur pour Pikachu');
  assert.deepEqual(applicableFlags(pika, { caught: true, shadow: true }), ['caught', 'shiny', 'lucky', 'shadow', 'hundo', 'dynamax', 'dupe'], 'une case cochée reste visible');
  const mew = E('151', 151, 1, 'Mew', 'Mew', ['psychic'], { rel: R({ untradable: true, shiny: '2021-02-20' }) });
  assert.equal(applicableFlags(mew).includes('lucky'), false, 'non échangeable : jamais chanceux');
  const zard = E('6', 6, 1, 'Dracaufeu', 'Charizard', ['fire'], { gmax: true, mega: true, rel: R({ shadow: '2019-07-22', gmax: null }) });
  assert.deepEqual(applicableFlags(zard), ['caught', 'lucky', 'shadow', 'purified', 'hundo', 'mega', 'dupe'], 'Gigamax pas sorti');
  const arceus = E('493', 493, 4, 'Arceus', 'Arceus', ['normal'], { rel: R({ released: null }) });
  assert.deepEqual(applicableFlags(arceus), [], 'pas sorti : aucune case');
  assert.deepEqual(progress([pika, arceus], {}, 'caught'), { owned: 0, total: 1 }, 'les Pokémon pas sortis ne comptent pas');
});
test('filterEntries : wishlist, doublons, sortis / pas sortis ; tri par date d’arrivée', () => {
  const list = [
    E('1', 1, 1, 'Bulbizarre', 'Bulbasaur', ['grass'], { rel: R({}) }),
    E('3', 3, 1, 'Florizarre', 'Venusaur', ['grass'], { rel: R({ released: '2016-07-07' }) }),
    E('493', 493, 4, 'Arceus', 'Arceus', ['normal'], { rel: R({ released: null }) }),
    E('999', 999, 9, 'Inconnu', 'Unknown', ['normal']),
  ];
  const d = { 1: { caught: true, dupe: true } };
  assert.deepEqual(keys(filterEntries(list, d, { status: 'wanted', wanted: { 3: true } })), ['3']);
  assert.deepEqual(keys(filterEntries(list, d, { status: 'dupe' })), ['1']);
  assert.deepEqual(keys(filterEntries(list, d, { releases: ['unreleased'] })), ['493']);
  assert.deepEqual(keys(filterEntries(list, d, { releases: ['released'] })), ['1', '3', '999'], 'sans info : considéré sorti');
  assert.deepEqual(keys(sortEntries(list, 'release-desc', 'fr')), ['3', '1', '493', '999'], 'dates inconnues à la fin');
  assert.deepEqual(keys(sortEntries(list, 'release-asc', 'fr')), ['1', '3', '493', '999']);
});
