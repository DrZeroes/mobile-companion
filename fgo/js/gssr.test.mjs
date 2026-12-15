import test from 'node:test';
import assert from 'node:assert/strict';
import { upcomingGssr, rankPools, poolName, gssrKind } from './gssr.mjs';
import { setDuel, undoDuel, duelKey, rateDuels, duelPoints, ranking, nextPair, progress, rankOf, scopeServants, SCOPES, ROUNDS } from './duel.mjs';
import { emptyCollection, migrateFgoCollection } from './collection.mjs';

test('upcomingGssr : décalage NA, passés retirés, triés', () => {
  const g = [
    { id: 'n', startJP: '2026-01-01', endJP: '2026-01-14' }, { id: 'a', startJP: '2025-01-01', endJP: '2025-01-15' },
    { id: 'old', startJP: '2024-08-04', endJP: '2024-08-14' },
  ];
  const r = upcomingGssr(g, 720, '2026-12-15T10:00:00Z');
  assert.deepEqual(r.map((x) => [x.id, x.naStart]), [['a', '2027-01-01'], ['n', '2028-01-01']]);
  assert.deepEqual(upcomingGssr(g, null, '2026-12-15'), []);
  assert.deepEqual([gssrKind(g[0]), gssrKind(g[2])], ['newYear', 'anniversary']);
});

test('rankPools : paliers, doublons, nouveaux ; un servant possédé mais voulu compte', () => {
  const col = { servants: { 1: {}, 2: {} }, wanted: { 2: { priority: 'a' }, 3: { priority: 'high' }, 4: { priority: 'normal' } } };
  const pools = [
    { title: 'dup', servants: [1] }, { title: 'neuf', servants: [8, 9] }, { title: 'S', servants: [1, 3] },
    { title: 'A', servants: [2] }, { title: 'N', servants: [4] }, { title: 'vide', servants: [] },
  ];
  const r = rankPools(pools, col);
  assert.deepEqual(r.map((x) => [x.title, x.score]), [['A', 6], ['S', 5], ['N', 3], ['neuf', 0.5], ['dup', 0]]);
  assert.deepEqual([r[1].wish, r[1].fresh, r[1].dupe], [0.5, 0.5, 0.5]);
  assert.deepEqual([r[0].wish, r[0].fresh, r[0].dupe], [1, 0, 0]);
  assert.equal(r[1].servants[0].id, 3);
  assert.deepEqual(rankPools(pools, col, 'fresh').map((x) => x.title), ['N', 'neuf', 'S', 'A', 'dup']);
});

test('rankPools : à égalité, le servant le mieux classé départage', () => {
  const col = { servants: {}, wanted: { 1: { priority: 'a', order: 2 }, 2: { priority: 'a', order: 1 } } };
  assert.deepEqual(rankPools([{ title: 'x', servants: [1] }, { title: 'y', servants: [2] }], col).map((p) => p.title), ['y', 'x']);
});

test('poolName : titres JP traduits, inconnus gardés', () => {
  assert.equal(poolName('白･三騎士･B宝具【弐】', 'en'), 'White (male) · 3 Knights · NP Buster 2');
  assert.equal(poolName('紅･EXTRA･補助宝具【壱】', 'fr'), 'Rouge (femmes) · EXTRA · NP de soutien 1');
  assert.equal(poolName('キャスター単体攻撃宝具＆補助宝具②', 'en'), 'Caster ST NP & Support NP 2');
  assert.equal(poolName('紅･エクストラⅡ【漆】', 'fr'), 'Rouge (femmes) · Extra II 7');
  assert.equal(poolName('謎', 'fr'), '謎');
});

test('rankPools : selon les duels, sans tenir compte de la wishlist', () => {
  const col = { servants: { 3: {} }, wanted: { 1: { priority: 'high' } }, duels: { '1-2': 2, '2-3': 2, '1-4': 4, '5-6': 0 } };
  const r = rankPools([{ title: 'un', servants: [1] }, { title: 'deux', servants: [2] }, { title: 'écartés', servants: [5, 6] }, { title: 'inconnu', servants: [9] }], col, 'duel');
  assert.deepEqual(r.map((p) => p.title), ['deux', 'inconnu', 'un', 'écartés']);
  assert.deepEqual([r[1].score, r[3].score], [5, 0]);
});

test('duels : enregistrement, annulation, lecture nettoyée', () => {
  let c = setDuel(emptyCollection(), 30, 4, 30);
  assert.deepEqual(c.duels, { '4-30': 30 });
  c = setDuel(c, 4, 5, 0);
  assert.deepEqual(undoDuel(c, duelKey(5, 4)).duels, { '4-30': 30 });
  const back = migrateFgoCollection(JSON.parse(JSON.stringify({ ...c, duels: { ...c.duels, '9-2': 9, x: 1, '1-2': 7 } })));
  assert.deepEqual(back.duels, { '4-30': 30, '4-5': 0 });
  const r = rateDuels(c.duels, [30, 4, 5, 6]);
  assert.deepEqual([r.get('5').out, r.get('30').out, duelPoints(r.get('6')) === 5 || duelPoints(r.get('6')) > 4.5], [true, false, true]);
});

test('duels : un tournoi complet retrouve les préférences, sans paire répétée', () => {
  const ids = Array.from({ length: 60 }, (_, i) => i + 1); // préférence réelle : petit numéro
  let c = emptyCollection();
  let n = 0;
  for (;;) {
    const rates = rateDuels(c.duels, ids);
    const pair = nextPair(c.duels, rates, ids);
    if (!pair) break;
    assert.equal(duelKey(...pair) in c.duels, false);
    c = setDuel(c, ...pair, Math.min(...pair.map(Number)));
    n += 1;
    assert.ok(n < 300);
  }
  assert.equal(n, (60 * ROUNDS) / 2);
  const rates = rateDuels(c.duels, ids);
  assert.equal(progress(rates, ids).left, 0);
  assert.equal(progress(rates, ids).pct, 100);
  assert.equal(progress(rateDuels({}, ids), ids).pct, 0);
  const order = ranking(rates, ids).map(Number);
  assert.equal(order.length, 60);
  const gap = order.reduce((s, id, i) => s + Math.abs(id - 1 - i), 0) / 60;
  assert.ok(gap < 5, `écart moyen de ${gap} places`);
  assert.ok(order.indexOf(1) < 4 && order.indexOf(60) > 55);
  assert.deepEqual([rankOf(10), rankOf(6.3), rankOf(5), rankOf(3.7), rankOf(0)], ['S', 'A', 'B', 'C', 'D']);
  const tiers = new Set(order.map((id) => rankOf(duelPoints(rates.get(String(id))))));
  assert.equal(tiers.size, 5, 'tous les rangs sont utilisés');
  assert.deepEqual(c.wanted, {}, 'wishlist intacte');
});

test('duels : « aucun des deux » écarte les servants de la suite', () => {
  const ids = [1, 2, 3, 4];
  const c = setDuel(emptyCollection(), 1, 2, 0);
  const rates = rateDuels(c.duels, ids);
  assert.deepEqual(nextPair(c.duels, rates, ids).sort(), ['3', '4']);
  assert.deepEqual(progress(rates, ids, 1), { round: 1, left: 1, pct: 50 });
});

test('duels : listes au choix', () => {
  const S = [
    { id: 1, rarity: 5, naAvailable: true, obtain: ['limited'] }, { id: 2, rarity: 5, naAvailable: true, obtain: ['permanent'] },
    { id: 3, rarity: 4, naAvailable: true, obtain: ['limited'] }, { id: 4, rarity: 3, naAvailable: true, obtain: ['permanent'] },
    { id: 5, rarity: 5, naAvailable: false, obtain: ['limited'] }, { id: 6, rarity: 4, naAvailable: true },
  ];
  const pick = (scope, opts) => scopeServants(S, scope, opts).map((s) => s.id);
  assert.deepEqual(SCOPES.map((v) => pick(v, { gssr: [S[4]] })), [[1, 2], [1], [1, 3], [1, 2, 3, 4, 6], [5]]);
  assert.deepEqual(pick('ssr', { naOnly: false }), [1, 2, 5]);
});
