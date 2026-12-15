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

test('rankPools : le plus de nouveaux, puis la note des duels', () => {
  const col = { servants: { 3: {} }, wanted: { 3: { priority: 'high' } }, duels: { '1-9': 1 } };
  const r = rankPools([{ title: 'doublon', servants: [3] }, { title: 'neuf', servants: [2] }, { title: 'aimé', servants: [1] }, { title: 'vide', servants: [] }], col, 'fresh');
  assert.deepEqual(r.map((x) => [x.title, x.fresh, x.dupe]), [['aimé', 1, 0], ['neuf', 1, 0], ['doublon', 0, 1]]);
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
  assert.equal(progress(c.duels, rates, ids).left, 0);
  assert.equal(progress(c.duels, rates, ids).pct, 100);
  assert.equal(progress({}, rateDuels({}, ids), ids).pct, 0);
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
  assert.deepEqual(progress(c.duels, rates, ids, 1), { round: 1, left: 1, pct: 50, bridge: false });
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

// Joue tous les duels proposés ; préférence réelle : petit numéro.
function playAll(duels, ids, jp, log = []) {
  let c = { ...emptyCollection(), duels };
  for (;;) {
    const pair = nextPair(c.duels, rateDuels(c.duels, ids), ids, ROUNDS, jp);
    if (!pair) return { duels: c.duels, log };
    assert.equal(duelKey(...pair) in c.duels, false);
    c = setDuel(c, ...pair, Math.min(...pair.map(Number)));
    log.push(pair);
    assert.ok(log.length < 900);
  }
}
const NA = Array.from({ length: 168 }, (_, i) => i + 35); // 35 à 202
const JP = Array.from({ length: 34 }, (_, i) => i + 1); // 1 à 34 : tous préférés aux NA
const jpSet = new Set(JP.map(String));
const jpPlace = (duels) => { const ids = [...NA, ...JP]; const order = ranking(rateDuels(duels, ids), ids); return JP.reduce((s, id) => s + order.indexOf(String(id)), 0) / JP.length; };

test('duels : servants JP ajoutés après coup → comparés aux NA déjà classés', () => {
  const first = playAll({}, NA, jpSet).duels;
  const { duels, log } = playAll(first, [...NA, ...JP], jpSet);
  const mixed = log.filter((p) => jpSet.has(p[0]) !== jpSet.has(p[1])).length;
  assert.ok(mixed / log.length > 0.8, `${mixed} duels JP-NA sur ${log.length}`);
  assert.ok(new Set(log.map((p) => p[1])).size > 30, 'adversaires variés');
  assert.ok(jpPlace(duels) < 45, `place moyenne ${jpPlace(duels)}`);
});

test('duels : JP et NA déjà classés séparément → quelques duels de raccord, puis fini', () => {
  const ids = [...NA, ...JP];
  const apart = { ...playAll({}, NA, jpSet).duels, ...playAll({}, JP, jpSet).duels };
  const p = progress(apart, rateDuels(apart, ids), ids, ROUNDS, jpSet);
  assert.deepEqual([p.left, p.bridge], [JP.length * 3, true]);
  const { duels, log } = playAll(apart, ids, jpSet);
  assert.equal(log.length, JP.length * 3);
  assert.ok(log.every((x) => jpSet.has(x[0]) && !jpSet.has(x[1])));
  assert.equal(progress(duels, rateDuels(duels, ids), ids, ROUNDS, jpSet).pct, 100);
  assert.ok(jpPlace(duels) < jpPlace(apart) - 20, `place moyenne ${jpPlace(apart)} → ${jpPlace(duels)}`);
});

test('GSSR selon les duels : rang de chaque servant et part de S / A', () => {
  let c = emptyCollection();
  for (const o of [2, 3, 4, 5, 6, 7]) c = setDuel(c, 1, o, 1);
  const [p] = rankPools([{ title: 'x', servants: [2, 1, 99] }], c, 'duel');
  assert.deepEqual(p.servants.map((x) => [x.id, x.rank]), [[1, 'S'], [99, null], [2, 'B']]);
  assert.equal(p.top.toFixed(2), '0.33');
});
