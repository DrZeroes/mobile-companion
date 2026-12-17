import test from 'node:test';
import assert from 'node:assert/strict';
import { seriesOf, parseSetList, parseSetPage, parseSetCode, withCodes, frenchNames, incomplete, mergeSpare, previousFound, borrowRates, fetchSpare } from './spare.mjs';
import { missingSets, setsWithoutRates } from '../check-sets.mjs';

const line = (slug, name, total, date) => `<tr>\n<td class="cen"><a href="/tcgpocket/${slug}"><u>${name}</u></a></td>${total ? `<td class="cen">${total}</td>` : ''}<td class="cen">${date}</td></tr>`;
const list = line('ocean', 'Legend of the Ocean', 3, 'December 16th 2026') + line('dualfusion', 'Dual Fusion', 2, 'October 29th 2026') + line('firstpartners', 'First Partners', 0, '') + line('promo-c', 'Promo-C', 0, '') + line('promo-b', 'Promo-B', 0, '');
const card = (n, name, rarity, details) => `<tr><td class="cen"><a href="/tcgpocket/ocean/">Ocean</a><br />${n} / 2<br /><img src="/tcgpocket/image/${rarity}.png" /></td>
<td><a href="/tcgpocket/ocean/00${n}.shtml"><img src="/tcgpocket/th/ocean/${n}.jpg" /></a></td><td class="cen" width="20%"><a href="/tcgpocket/ocean/00${n}.shtml">${name}</a></td><td>${details}</td></tr>`;
const water = '<b>150HP</b> <img border="0" src="/tcgpocket/image/electric.png">';
const page = `<img src="booster.jpg" height="300" width="156" alt="Legend of the Ocean - Booster" />${card(1, 'Mega <font size="2">Starmie</font> ex', 'star2', water)}${card(2, 'Mega <font>Starmie</font> ex', 'star2', water)}${card(3, "Blue's Feather", 'diamond1', '<div align="right">Trainer</div>')}`;
const C2 = { slug: 'ocean', code: 'C2', name: 'Legend of the Ocean', total: 3, releaseDate: '2026-12-16' };

test('seriesOf et code lu sur Bulbapedia', () => {
  assert.deepEqual(['C2', 'B4b', 'PROMO-C', 'SP1'].map(seriesOf), ['C', 'B', 'C', 'Special']);
  assert.equal(parseSetCode('|setname=X\n|setlogo=C2 Set Logo EN.png\n'), 'C2');
  assert.equal(parseSetCode('|setlogo='), null);
});

test('parseSetList et withCodes', () => {
  const l = parseSetList(list);
  assert.deepEqual(l.map((s) => [s.slug, s.total, s.releaseDate]), [
    ['ocean', 3, '2026-12-16'], ['dualfusion', 2, '2026-10-29'], ['firstpartners', null, null], ['promo-c', null, null], ['promo-b', null, null]]);
  const known = [{ code: 'C1', name: { en: 'Dual Fusion' } }, { code: 'SP1', name: { en: 'Special Pack: First Partners' } }];
  assert.deepEqual(withCodes(l, known).map((s) => s.code), [null, 'C1', 'SP1', 'PROMO-C', 'PROMO-B']);
  assert.equal(withCodes(l, known, { 'Legend of the Ocean': 'C2' })[0].code, 'C2');
});

test('parseSetPage: cartes lues, 2e illustration = SAR, page inattendue refusée', () => {
  const { packs, cards } = parseSetPage(page, C2);
  assert.deepEqual(packs.map((p) => [p.name, p.image]), [['Legend of the Ocean', 'https://www.serebii.net/tcgpocket/ocean/booster.jpg']]);
  assert.deepEqual(cards.map((c) => [c.id, c.name, c.rarity, c.element, c.type, c.health, c.packs.length]), [
    ['C2-001', 'Mega Starmie ex', 'SR', 'lightning', 'pokemon', 150, 1], ['C2-002', 'Mega Starmie ex', 'SAR', 'lightning', 'pokemon', 150, 1],
    ['C2-003', 'Blue’s Feather', 'C', null, 'item', null, 1]]);
  assert.throws(() => parseSetPage('<html></html>', C2), /illisible/);
  assert.throws(() => parseSetPage(page.replaceAll('star2', 'mystere'), C2), /illisible/);
});

test('frenchNames: carte connue, espèce, formes, sinon anglais', () => {
  const fr = frenchNames([{ name: { en: 'Oddish', fr: 'Mystherbe' } }], [{ en: 'Starmie', fr: 'Staross' }, { en: 'Perrserker', fr: 'Berserkatt' }], { Grimsley: 'Pieris' });
  assert.deepEqual(['Oddish', 'Mega Starmie ex', 'Galarian Perrserker ex', 'Grimsley', 'Giant Bomb'].map(fr), ['Mystherbe', 'Méga-Staross-ex', 'Berserkatt de Galar-ex', 'Pieris', 'Giant Bomb']);
});

const sets = [{ code: 'C1', series: 'C', releaseDate: '2026-10-29', packs: ['One'], pullRates: { r: 1 } }, { code: 'PROMO-C', series: 'C', packs: [] }, { code: 'SP1', series: 'Special', packs: [] }];
const cards = [{ id: 'C1-001', set: 'C1', number: 1, rarity: 'C' }, { id: 'C1-002', set: 'C1', number: 2, rarity: 'SR' }, { id: 'C1-003', set: 'C1', number: 3, rarity: 'SAR' }];
const found = () => [{ set: C2, ...parseSetPage(page, C2) }];

test('mergeSpare: extension insérée avant les promos, existant intact, source principale prioritaire', () => {
  const m = mergeSpare({ sets, cards }, found(), { setNames: { C2: 'Océans' } });
  assert.deepEqual(m.sets.map((s) => s.code), ['C1', 'C2', 'PROMO-C', 'SP1']);
  assert.deepEqual([m.sets[1].name.fr, m.added.length, m.cards.length], ['Océans', 3, 6]);
  const official = { id: 'C2-001', set: 'C2', number: 1, name: { en: 'Officiel' } };
  const n = mergeSpare({ sets: [...sets, { code: 'C2', series: 'C', packs: ['Silver'] }], cards: [...cards, official] }, found());
  assert.equal(n.cards.find((c) => c.id === 'C2-001'), official);
  assert.deepEqual(n.added.map((c) => [c.id, c.packs]), [['C2-002', ['Silver']], ['C2-003', ['Silver']]]);
});

test('previousFound: les ajouts du dernier passage survivent à une panne', () => {
  const m = mergeSpare({ sets, cards }, found());
  const again = mergeSpare({ sets, cards }, previousFound(m.sets, m.cards));
  assert.deepEqual(again.cards, m.cards);
  assert.deepEqual(again.sets, m.sets);
  const both = mergeSpare({ sets, cards }, [...found(), ...previousFound(m.sets, m.cards)]);
  assert.equal(both.cards.length, m.cards.length, 'lue aujourd’hui et déjà là au dernier passage : pas de doublon');
});

test('borrowRates: taux de la dernière extension comparable, signalés', () => {
  const m = mergeSpare({ sets, cards }, found());
  const r = borrowRates(m.sets, m.cards);
  assert.deepEqual([r[1].pullRates, r[1].pullRatesFrom, r[2].pullRates], [{ r: 1 }, 'C1', undefined]);
  // Extension venue de la source principale, mais sans ses taux : empruntés aussi.
  const main = borrowRates(m.sets.map(({ via, ...s }) => s), m.cards);
  assert.equal(main[1].pullRatesFrom, 'C1');
});

test('incomplete: total dépassé, promos en cours, extension complète laissée en paix', () => {
  const l = withCodes(parseSetList(list), [{ code: 'C1', name: { en: 'Dual Fusion' } }, { code: 'SP1', name: { en: 'First Partners' } }]);
  assert.deepEqual(incomplete(l, [{ set: 'C1' }]).map((s) => s.slug), ['ocean', 'dualfusion', 'promo-c']);
  assert.deepEqual(incomplete(l, [{ set: 'C1' }], new Set(['C1'])).map((s) => s.slug), ['ocean', 'promo-c']);
});

test('fetchSpare: liste illisible = erreur ; alerte sur une extension sortie et absente', async () => {
  await assert.rejects(fetchSpare({ known: [], cards: [] }, { fetchImpl: async () => ({ ok: true, arrayBuffer: async () => new TextEncoder().encode(list) }) }), /illisible/);
  const sets = [{ code: 'C1', name: { en: 'Dual Fusion' } }, { code: 'SP1', name: { en: 'First Partners' } }];
  assert.deepEqual(missingSets(parseSetList(list), sets, '2026-12-16').map((s) => s.slug), ['ocean']);
  assert.deepEqual(missingSets(parseSetList(list), sets, '2026-12-15'), []);
});

test('setsWithoutRates: booster sans taux signalé, promos ignorées', () => {
  const sets = [{ code: 'C1', packs: ['P'], pullRates: { r: 1 } }, { code: 'C2', packs: ['Q'] }, { code: 'PROMO-C', packs: [] }, { code: 'PROMO-B', packs: ['x'] }];
  assert.deepEqual(setsWithoutRates(sets).map((s) => s.code), ['C2']);
});
