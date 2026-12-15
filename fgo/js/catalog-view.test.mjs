import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FACETS, ORDERS, CE_TYPES, SORTS, labelKey, facetOptions, matchesQuery,
  filterServants, sortServants, filterCes, costumeOptions,
} from './catalog-view.mjs';

const S = [
  { id: 1, name: 'Mash Kyrielight', classGroup: 'shielder', rarity: 4, attribute: 'earth', npCard: 'arts', npTarget: 'support', gender: 'female', illustrator: 'Takashi Takeuchi', voice: 'Rie Takahashi', naAvailable: true },
  { id: 11, name: 'Emiya', classGroup: 'archer', rarity: 4, attribute: 'human', npCard: 'buster', npTarget: 'aoe', gender: 'male', illustrator: 'Takashi Takeuchi', voice: 'Junichi Suwabe', naAvailable: true },
  { id: 413, name: 'Aozaki Aoko', classGroup: 'foreigner', rarity: 5, attribute: 'human', npCard: 'arts', npTarget: 'support', gender: 'female', illustrator: 'Koyama Hirokazu', voice: 'Haruka Tomatsu', naAvailable: true },
  { id: 444, name: 'U-Olga Marie', classGroup: 'beast', rarity: 5, attribute: 'star', npCard: 'buster', npTarget: 'aoe', gender: 'female', illustrator: 'Takashi Takeuchi', voice: 'Madoka Yonezawa', naAvailable: false },
  { id: 10, name: "Chevalier d'Éon", classGroup: 'saber', rarity: 4, attribute: 'human', npCard: 'arts', npTarget: 'support', gender: 'other', illustrator: 'Daisuke Moriyama', voice: 'Chiwa Saito', naAvailable: true },
];
const ids = (l) => l.map((s) => s.id);

test('constantes', () => {
  assert.deepEqual(FACETS, ['classGroup', 'rarity', 'attribute', 'npCard', 'npTarget', 'gender', 'obtain', 'origin']);
  assert.equal(ORDERS.classGroup.length, 15);
  assert.deepEqual(ORDERS.rarity, [5, 4, 3, 2, 1, 0]);
  assert.deepEqual(SORTS, ['id', 'name', 'rarity']);
  assert.equal(CE_TYPES.length, 9);
  assert.ok(CE_TYPES.includes('unknown'));
  assert.equal(labelKey('classGroup', 'saber'), 'classGroup.saber');
  assert.equal(labelKey('rarity', 5), 'rarity.5');
});
test('facetOptions : valeurs présentes dans l\'ordre, inconnues en fin', () => {
  assert.deepEqual(facetOptions(S, 'classGroup'), ['saber', 'archer', 'shielder', 'foreigner', 'beast']);
  assert.deepEqual(facetOptions(S, 'rarity'), [5, 4]);
  assert.deepEqual(facetOptions([...S, { attribute: 'zeta' }, { attribute: 'alpha' }], 'attribute'), ['human', 'earth', 'star', 'alpha', 'zeta']);
});
test('matchesQuery : casse et accents ignorés, vide = vrai', () => {
  assert.equal(matchesQuery(S[4], 'eon', ['name']), true);
  assert.equal(matchesQuery(S[0], 'TAKEUCHI', ['name', 'illustrator']), true);
  assert.equal(matchesQuery(S[0], 'zzz', ['name']), false);
  assert.equal(matchesQuery(S[0], '  ', ['name']), true);
});
test('filterServants : NA par défaut, facettes, statut, recherche', () => {
  assert.deepEqual(ids(filterServants(S)), [1, 11, 413, 10]);
  assert.deepEqual(ids(filterServants(S, { naOnly: false })), [1, 11, 413, 444, 10]);
  assert.deepEqual(ids(filterServants(S, { filters: { npCard: 'arts', rarity: '4' } })), [1, 10]);
  assert.deepEqual(ids(filterServants(S, { filters: { gender: null, attribute: '' } })), [1, 11, 413, 10]);
  const owned = new Set(['1', '444']);
  assert.deepEqual(ids(filterServants(S, { status: 'owned', owned, naOnly: false })), [1, 444]);
  assert.deepEqual(ids(filterServants(S, { status: 'missing', owned })), [11, 413, 10]);
  assert.deepEqual(ids(filterServants(S, { status: 'wanted', wanted: new Set(['413']) })), [413]);
  assert.deepEqual(ids(filterServants(S, { query: 'suwabe' })), [11]);
});
test('sortServants : 4 tris, copie', () => {
  assert.deepEqual(ids(sortServants(S, 'id-desc')), [444, 413, 11, 10, 1]);
  assert.deepEqual(ids(sortServants(S, 'id-asc')), [1, 10, 11, 413, 444]);
  assert.deepEqual(ids(sortServants(S, 'name')), [413, 10, 11, 1, 444]);
  assert.deepEqual(ids(sortServants(S, 'rarity')), [444, 413, 11, 10, 1]);
  assert.deepEqual(ids(sortServants(S, 'nope')), [444, 413, 11, 10, 1]);
  assert.deepEqual(ids(S), [1, 11, 413, 444, 10], 'entrée non triée sur place');
});
test('filterCes', () => {
  const C = [
    { id: 1, name: 'Tenacity', rarity: 1, ceType: 'normal', naAvailable: true },
    { id: 191, name: 'Crown of the Star', rarity: 4, ceType: 'svtEquipFriendShip', naAvailable: true },
    { id: 2683, name: '人理の徒', rarity: 5, ceType: 'normal', naAvailable: false },
  ];
  assert.deepEqual(ids(filterCes(C)), [1, 191]);
  assert.deepEqual(ids(filterCes(C, { naOnly: false, rarity: '5' })), [2683]);
  assert.deepEqual(ids(filterCes(C, { ceType: 'svtEquipFriendShip' })), [191]);
  assert.deepEqual(ids(filterCes(C, { status: 'owned', owned: new Set(['191']) })), [191]);
  assert.deepEqual(ids(filterCes(C, { status: 'missing', owned: new Set(['191']) })), [1]);
  assert.deepEqual(ids(filterCes(C, { query: 'crown' })), [191]);
});
test('costumeOptions : doublons numérotés, nom vide → #N', () => {
  assert.deepEqual(costumeOptions({ costumes: [
    { id: 800130, name: 'Swimsuit' }, { id: 800140, name: 'Ortinax' },
    { id: 800150, name: 'Ortinax' }, { id: 800160, name: '' },
  ] }), [
    { id: 800130, label: 'Swimsuit' }, { id: 800140, label: 'Ortinax' },
    { id: 800150, label: 'Ortinax (2)' }, { id: 800160, label: '#4' },
  ]);
  assert.deepEqual(costumeOptions({}), []);
});
test('filtres multiples (boutons) : OU dans une facette, ET entre facettes', async () => {
  const { selectedValues, toggleValue, CHIP_FACETS, SELECT_FACETS, classIconUrl } = await import('./catalog-view.mjs');
  assert.deepEqual(CHIP_FACETS, ['classGroup', 'rarity', 'npCard', 'npTarget', 'obtain', 'origin']);
  assert.deepEqual(SELECT_FACETS, ['attribute', 'gender']);
  assert.deepEqual(selectedValues(['5', 4, '', null]), ['5', '4']);
  assert.deepEqual(selectedValues('arts'), ['arts']);
  assert.deepEqual(selectedValues(null), []);
  assert.deepEqual(toggleValue(['5'], 4), ['5', '4']);
  assert.deepEqual(toggleValue(['5', '4'], '5'), ['4']);
  assert.deepEqual(toggleValue(undefined, 'arts'), ['arts']);
  assert.deepEqual(ids(filterServants(S, { filters: { classGroup: ['archer', 'saber'] } })), [11, 10]);
  assert.deepEqual(ids(filterServants(S, { filters: { classGroup: ['archer', 'saber'], npCard: ['arts'] } })), [10]);
  assert.deepEqual(ids(filterServants(S, { filters: { rarity: [] } })), [1, 11, 413, 10]);
  assert.equal(classIconUrl('saber'), 'https://static.atlasacademy.io/JP/ClassIcons/class3_1.png');
  assert.equal(classIconUrl('nope'), null);
});
test('facette multivaluée obtain : options aplaties, un mode coché suffit', () => {
  const L = [
    { id: 1, obtain: ['heroine'], naAvailable: true, name: 'a' },
    { id: 11, obtain: ['permanent', 'friendPoint'], naAvailable: true, name: 'b' },
    { id: 413, obtain: ['limited'], naAvailable: true, name: 'c' },
    { id: 9, obtain: [], naAvailable: true, name: 'd' },
  ];
  assert.deepEqual(facetOptions(L, 'obtain'), ['permanent', 'limited', 'friendPoint', 'heroine']);
  assert.deepEqual(ids(filterServants(L, { filters: { obtain: ['friendPoint'] } })), [11]);
  assert.deepEqual(ids(filterServants(L, { filters: { obtain: ['limited', 'heroine'] } })), [1, 413]);
  assert.deepEqual(ids(filterServants(L, { filters: { obtain: [] } })), [1, 11, 413, 9]);
});
test('naRelease : sorti, estimé, imminent, inconnu', async () => {
  const { naRelease } = await import('./catalog-view.mjs');
  assert.deepEqual(naRelease({ naAvailable: true, releasedJP: '2024-04-26' }, 700, '2026-12-01'), { status: 'out', date: null });
  assert.deepEqual(naRelease({ naAvailable: false, releasedJP: '2025-06-01' }, 700, '2026-12-01'), { status: 'estimate', date: '2027-05-02' });
  assert.deepEqual(naRelease({ naAvailable: false, releasedJP: '2024-12-11' }, 700, '2026-12-01'), { status: 'soon', date: '2026-11-11' });
  assert.deepEqual(naRelease({ naAvailable: false, releasedJP: null }, 700, '2026-12-01'), { status: 'unknown', date: null });
  assert.deepEqual(naRelease({ naAvailable: false, releasedJP: '2025-06-01' }, null, '2026-12-01'), { status: 'unknown', date: null });
});
test('tri clé-sens : N°, nom, rareté, anciennes valeurs', async () => {
  const { parseSort } = await import('./catalog-view.mjs');
  const L = [
    { id: 1, name: 'Mash', rarity: 4, releasedJP: null },
    { id: 11, name: 'Emiya', rarity: 4, releasedJP: '2015-07-30' },
    { id: 413, name: 'Aoko', rarity: 5, releasedJP: '2024-04-26' },
    { id: 10, name: "d'Eon", rarity: 4, releasedJP: '2015-07-30' },
  ];
  assert.deepEqual(parseSort('name'), { key: 'name', dir: 'asc' });
  assert.deepEqual(parseSort('rarity'), { key: 'rarity', dir: 'desc' });
  assert.deepEqual(parseSort('nope-asc'), { key: 'id', dir: 'desc' });
  assert.deepEqual(ids(sortServants(L, 'id-asc')), [1, 10, 11, 413]);
  assert.deepEqual(ids(sortServants(L, 'rarity-asc')), [1, 10, 11, 413]);
  assert.deepEqual(parseSort('release-desc'), { key: 'id', dir: 'desc' }, 'ancien tri retiré → N°');
  assert.deepEqual(ids(sortServants(L, 'name-desc')), [1, 11, 10, 413]);
});
test('traits : filtre ET, libellés, options par fréquence', async () => {
  const { traitLabel, traitOptions } = await import('./catalog-view.mjs');
  const L = [
    { id: 1, traits: ['dragon', 'king'], naAvailable: true, name: 'a' },
    { id: 2, traits: ['king'], naAvailable: true, name: 'b' },
    { id: 3, traits: [], naAvailable: true, name: 'c' },
  ];
  assert.deepEqual(ids(filterServants(L, { traits: ['king'] })), [1, 2]);
  assert.deepEqual(ids(filterServants(L, { traits: ['king', 'dragon'] })), [1]);
  assert.deepEqual(ids(filterServants(L, { traits: [] })), [1, 2, 3]);
  assert.equal(traitLabel('weakToEnumaElish'), 'Weak To Enuma Elish');
  assert.equal(traitLabel('hasSupereffectiveNPAgainstAlignmentGood'), 'Has Supereffective NP Against Alignment Good');
  assert.deepEqual(traitOptions(L), [{ name: 'king', count: 2 }, { name: 'dragon', count: 1 }]);
});

test('sortServants date : récentes d’abord, sans date en dernier, inversable', async () => {
  const { sortServants } = await import('./catalog-view.mjs');
  const L = [{ id: 1, name: 'a', rarity: 5 }, { id: 2, name: 'b', rarity: 4 }, { id: 3, name: 'c', rarity: 3 }];
  const dates = { 1: { date: '2025-01-01' }, 3: { date: '2026-06-01' } };
  assert.deepEqual(sortServants(L, 'date-desc', dates).map((s) => s.id), [3, 1, 2]);
  assert.deepEqual(sortServants(L, 'date-asc', dates).map((s) => s.id), [1, 3, 2]);
});

test('sortServants colonnes de la collection : niveau, skill… ; non possédé en dernier', async () => {
  const { sortServants, parseSort } = await import('./catalog-view.mjs');
  const L = [{ id: 1, name: 'a', rarity: 5 }, { id: 2, name: 'b', rarity: 4 }, { id: 3, name: 'c', rarity: 3 }];
  const units = { 1: { level: 80, skill1: 10 }, 2: { level: 90, skill1: 4 } };
  assert.deepEqual(sortServants(L, 'level-desc', units).map((s) => s.id), [2, 1, 3]);
  assert.deepEqual(sortServants(L, 'skill1-asc', units).map((s) => s.id), [2, 1, 3]);
  assert.deepEqual(parseSort('bond'), { key: 'bond', dir: 'desc' });
});

test('filterCes : effets (tous exigés), obtention, recherche par n°', () => {
  const list = [
    { id: 34, name: 'Kaleidoscope', rarity: 5, naAvailable: true, effects: ['npStart'], obtain: 'permanent' },
    { id: 1572, name: 'Ultimate Harmony', rarity: 3, naAvailable: true, effects: ['quick', 'arts', 'starRegen'], obtain: 'limited' },
    { id: 2, name: 'Old', rarity: 1, naAvailable: true },
  ];
  const ids2 = (l) => l.map((c) => c.id);
  assert.deepEqual(ids2(filterCes(list, { effects: ['quick', 'arts'] })), [1572]);
  assert.deepEqual(ids2(filterCes(list, { effects: ['quick', 'npStart'] })), []);
  assert.deepEqual(ids2(filterCes(list, { obtain: 'permanent' })), [34]);
  assert.deepEqual(ids2(filterCes(list, { query: '#34' })), [34]);
  assert.deepEqual(ids2(filterCes(list, { query: '1572' })), [1572]);
});

test('ceRelease : JP exacte / ≈, NA connue, estimation pour une CE pas encore en NA', async () => {
  const { ceRelease } = await import('./catalog-view.mjs');
  assert.deepEqual(ceRelease({ naAvailable: true, releasedJP: '2024-12-01', releasedJPApprox: false, releasedNA: '2026-12-01', releasedNAApprox: false }, 720, '2026-12-03'),
    { jp: { date: '2024-12-01', approx: false }, na: { date: '2026-12-01', approx: false } });
  const r = ceRelease({ naAvailable: false, releasedJP: '2025-08-03', releasedJPApprox: false }, 720, '2026-12-03');
  assert.deepEqual(r.na, { date: '2027-07-24', approx: true, estimate: true, passed: false });
  assert.deepEqual(ceRelease({ naAvailable: true }, 720, '2026-12-03'), { jp: null, na: null });
});

test('activeFilterCount / activeCeFilterCount', async () => {
  const { activeFilterCount, activeCeFilterCount } = await import('./catalog-view.mjs');
  const base = { query: '', filters: {}, traits: [], status: 'all', naOnly: true, sort: 'name-asc' };
  assert.equal(activeFilterCount(base), 0, 'le tri ne compte pas');
  assert.equal(activeFilterCount({ ...base, query: 'arthur', filters: { rarity: ['5', '4'], npCard: [], gender: 'female' }, traits: ['dragon'], naOnly: false, status: 'owned' }), 6);
  assert.equal(activeFilterCount({ ...base, status: 'owned' }, { showStatus: false }), 0);
  const ce = { query: '', rarity: null, ceType: null, obtain: null, status: 'all', naOnly: true, effects: [] };
  assert.equal(activeCeFilterCount(ce), 0);
  assert.equal(activeCeFilterCount({ ...ce, rarity: '5', obtain: 'shop', effects: ['npStart', 'buster'] }), 4);
});

test('unitStats : courbe au niveau + Fou ; tri par ATK / PV calculés', async () => {
  const { unitStats, sortServants } = await import('./catalog-view.mjs');
  const growth = { atk: [100, 200, 300], hp: [1000, 2000, 3000] };
  assert.deepEqual(unitStats(growth, { level: 2, atkFou: 1000, hpFou: 2000 }), { atk: 1200, hp: 4000 });
  assert.deepEqual(unitStats(growth, { level: 120 }), { atk: 300, hp: 3000 }, 'borné à la courbe');
  assert.equal(unitStats(null, { level: 1 }), null);
  const list = [{ id: 1, name: 'a', rarity: 5 }, { id: 2, name: 'b', rarity: 5 }, { id: 3, name: 'c', rarity: 5 }];
  const units = { 1: { atk: 9000 }, 2: { atk: 12000 }, 3: {} };
  assert.deepEqual(sortServants(list, 'atk-desc', units).map((s) => s.id), [2, 1, 3]);
  assert.deepEqual(sortServants(list, 'hpFou-asc', { 1: { hpFou: 2000 }, 2: { hpFou: 0 }, 3: { hpFou: 1000 } }).map((s) => s.id), [2, 3, 1]);
});

test('bondInfo : palier suivant, reste jusqu au lien 10, tri croissant par défaut', async () => {
  const { bondInfo, unitStats, parseSort } = await import('./catalog-view.mjs');
  const curve = [3000, 9125, 15250, 21375, 27500, 310000, 610000, 930000, 1270000, 1640000, 2730000, 3960000, 5320000, 6820000, 8460000];
  assert.deepEqual(bondInfo(curve, 0), { bondNext: 3000, bondTo10: 1640000, bondPct: 0 });
  assert.equal(bondInfo(curve, 10).bondPct, 0, 'au lien 10, la barre repart vers le 15');
  const b7 = bondInfo(curve, 7);
  assert.equal(b7.bondNext, 320000);
  assert.equal(b7.bondTo10, 1030000);
  assert.deepEqual(bondInfo(curve, 15), { bondNext: null, bondTo10: null, bondPct: 1 });
  assert.equal(bondInfo(curve, 12).bondTo10, null);
  assert.deepEqual(bondInfo(undefined, 3), {});
  assert.equal(unitStats({ atk: [1], hp: [1], bond: curve }, { level: 1, bond: 9 }).bondNext, 370000);
  assert.equal(parseSort('bondNext').dir, 'asc');
});

test('filterFou : bornes min / max incluses, vides ignorées, comptées dans les filtres actifs', async () => {
  const { filterFou, normFouRange, activeFilterCount } = await import('./catalog-view.mjs');
  const list = [{ id: 1 }, { id: 2 }, { id: 3 }];
  const units = { 1: { atkFou: 2000, hpFou: 2000 }, 2: { atkFou: 1000, hpFou: 0 }, 3: {} };
  const ids = (r) => filterFou(list, units, r).map((s) => s.id);
  assert.deepEqual(ids({}), [1, 2, 3]);
  assert.deepEqual(ids({ atkFou: { min: 1000 } }), [1, 2]);
  assert.deepEqual(ids({ atkFou: { max: 1000 } }), [2, 3]);
  assert.deepEqual(ids({ atkFou: { min: 1000 }, hpFou: { max: 1000 } }), [2]);
  assert.deepEqual(ids({ hpFou: { min: '', max: '' } }), [1, 2, 3]);
  assert.deepEqual(normFouRange({ atkFou: { min: '500' } }).atkFou, { min: 500, max: null });
  const base = { query: '', filters: {}, traits: [], naOnly: true };
  assert.equal(activeFilterCount({ ...base, fou: { atkFou: { min: 1000, max: 2000 }, hpFou: {} } }), 2);
});

test('tierValue : ordre SSS → D, inconnu = null ; tri par rang du meilleur au moins bon', async () => {
  const { tierValue, sortServants, parseSort } = await import('./catalog-view.mjs');
  assert.equal(tierValue('SSS'), 0);
  assert.ok(tierValue('A+') < tierValue('A'));
  assert.equal(tierValue('?'), null);
  assert.equal(parseSort('tierAm').dir, 'asc');
  const list = [{ id: 1 }, { id: 2 }, { id: 3 }];
  assert.deepEqual(sortServants(list, 'tierGp-asc', { 1: { tierGp: tierValue('B') }, 2: { tierGp: tierValue('S') }, 3: {} }).map((s) => s.id), [2, 1, 3]);
});

test('tri multiple : parseSorts, nextSort (clic / Maj+clic), départage par le 2e critère', async () => {
  const { parseSorts, nextSort, sortRank, sortServants } = await import('./catalog-view.mjs');
  assert.deepEqual(parseSorts('rarity-desc,name-asc,bogus,rarity-asc'), [{ key: 'rarity', dir: 'desc' }, { key: 'name', dir: 'asc' }]);
  assert.deepEqual(parseSorts(''), [{ key: 'id', dir: 'desc' }]);
  assert.equal(nextSort('id-desc', 'name'), 'name-asc');
  assert.equal(nextSort('name-asc', 'name'), 'name-desc');
  assert.equal(nextSort('rarity-desc,name-asc', 'rarity'), 'rarity-desc', 'clic simple : remplace le tri multiple');
  assert.equal(nextSort('rarity-desc', 'name', true), 'rarity-desc,name-asc');
  assert.equal(nextSort('rarity-desc,name-asc', 'name', true), 'rarity-desc,name-desc');
  assert.equal(nextSort('a-x,rarity-desc,name-asc,level-desc'.replace('a-x,', ''), 'bond', true), 'name-asc,level-desc,bond-desc', '3 critères au plus');
  assert.deepEqual(sortRank('rarity-desc,name-asc', 'name'), { pos: 2, dir: 'asc', multi: true });
  assert.equal(sortRank('rarity-desc', 'name'), null);
  const list = [{ id: 1, name: 'Bea', rarity: 5 }, { id: 2, name: 'Ann', rarity: 4 }, { id: 3, name: 'Ann', rarity: 5 }];
  assert.deepEqual(sortServants(list, 'rarity-desc,name-asc').map((s) => s.id), [3, 1, 2]);
  assert.deepEqual(sortServants(list, 'name-asc,rarity-asc').map((s) => s.id), [2, 3, 1]);
  const units = { 1: { level: 90 }, 2: { level: 90 }, 3: { level: 80 } };
  assert.deepEqual(sortServants(list, 'level-desc,name-asc', units).map((s) => s.id), [2, 1, 3]);
  assert.deepEqual(sortServants(list, 'id-asc').map((s) => s.id), [1, 2, 3]);
});
test('filterServants : recherche par nom secondaire, mots dans le désordre', () => {
  const L = [{ id: 312, name: 'Tam Lin Lancelot', aliases: ['Mélusine'], naAvailable: true }, { id: 67, name: 'Medea (Lily)', aliases: [], naAvailable: true }];
  assert.deepEqual(filterServants(L, { query: 'melusine' }).map((s) => s.id), [312]);
  assert.deepEqual(filterServants(L, { query: 'lily medea' }).map((s) => s.id), [67]);
  assert.deepEqual(filterServants(L, { query: 'lancelot lily' }), []);
});
test('GRAND_SLOTS : chaque classe dans une seule case, Extra I / Extra II', async () => {
  const { GRAND_SLOTS, extraSlotOf } = await import('./catalog-view.mjs');
  assert.deepEqual(GRAND_SLOTS.flatMap((g) => g.classes).sort(), [...ORDERS.classGroup].sort());
  assert.deepEqual(['ruler', 'shielder', 'beast', 'saber'].map(extraSlotOf), ['extra1', 'extra1', 'extra2', null]);
});

test('recherche par surnom : Castoria, Artoria, Jalter', async () => {
  const { matchesServant } = await import('./catalog-view.mjs');
  const castoria = { id: 284, name: 'Altria Caster', aliases: [] };
  assert.deepEqual(['castoria', 'artoria caster', 'altria', '', 'jalter'].map((q) => matchesServant(castoria, q)), [true, true, true, true, false]);
  assert.equal(matchesServant({ id: 106, name: "Jeanne d'Arc (Alter)" }, 'Jalter'), true);
});
