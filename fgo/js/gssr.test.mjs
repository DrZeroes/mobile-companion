import test from 'node:test';
import assert from 'node:assert/strict';
import { upcomingGssr, rankPools, poolName, gssrKind } from './gssr.mjs';
import { rankedIds, newDuel, nextDuel, isDone, opponentIndex, maxRounds, placeAt } from './duel.mjs';
import { emptyCollection, migrateFgoCollection, setWantedTier } from './collection.mjs';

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

test('duels : insertion par comparaisons, palier repris, ordre gardé à la lecture', () => {
  let c = emptyCollection();
  for (const [id, tier] of [[10, 'high'], [20, 'a'], [30, 'b']]) c = setWantedTier(c, id, tier);
  // Le servant 25 est préféré à 30 mais pas à 20 ni à 10.
  const better = (opp) => 25 < Number(opp);
  const ranked = rankedIds(c.wanted);
  let d = newDuel(ranked);
  assert.equal(maxRounds(d), 2);
  let played = 0;
  while (!isDone(d)) { d = nextDuel(d, better(ranked[opponentIndex(d)])); played += 1; }
  assert.ok(played <= 2);
  c = placeAt(c, 25, d.lo, ranked);
  assert.deepEqual(rankedIds(c.wanted), ['10', '20', '25', '30']);
  assert.equal(c.wanted['25'].priority, 'b');
  c = placeAt(c, 99, 4, rankedIds(c.wanted)); // tout en bas : palier du dernier
  c = placeAt(c, 5, 0, rankedIds(c.wanted)); // tout en haut : S
  assert.equal(c.wanted['5'].priority, 'high');
  const back = migrateFgoCollection(JSON.parse(JSON.stringify(c)));
  assert.deepEqual(rankedIds(back.wanted), ['5', '10', '20', '25', '30', '99']);
  assert.equal('order' in setWantedTier(back, 25, 'a').wanted['25'], false, 'changé de palier à la main : en fin de palier');
  assert.equal(placeAt(emptyCollection(), 1, 0, []).wanted['1'], undefined);
});
