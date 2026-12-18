import test from 'node:test';
import assert from 'node:assert/strict';
import { buildKit, effectRows, fillText, fetchKit, kitUrl } from './kit.mjs';

const fn = (o) => ({ funcType: 'addStateShort', funcTargetType: 'self', funcTargetTeam: 'playerAndEnemy', funcPopupText: '', buffs: [], svals: [], ...o });
const vals = (xs, o = {}) => xs.map((Value) => ({ Rate: 1000, Value, ...o }));

test('effectRows: buff en %, jauge NP en %, étoiles en nombre', () => {
  const atk = effectRows(fn({ buffs: [{ type: 'upAtk', name: 'ATK Up' }], svals: vals([100, 200], { Turn: 3, Count: -1 }) }))[0];
  assert.deepEqual([atk.label, atk.turns, atk.count, atk.levels], ['ATK Up', 3, null, ['10 %', '20 %']]);
  assert.deepEqual(effectRows(fn({ funcType: 'gainNp', funcPopupText: 'NP Gain', svals: vals([2000, 3000]) }))[0].levels, ['20 %', '30 %']);
  assert.equal(effectRows(fn({ funcType: 'gainStar', funcPopupText: 'Stars', svals: vals([15, 15]) }))[0].fixed, '15');
});

test('effectRows: effet réservé à l’ennemi, effet caché et valeur inconnue', () => {
  assert.deepEqual(effectRows(fn({ funcType: 'hastenNpturn', funcPopupText: 'Charge', funcTargetTeam: 'enemy', svals: vals([1]) })), []);
  assert.deepEqual(effectRows(fn({ buffs: [{ type: 'addIndividuality', name: '' }], svals: vals([9999]) })), []);
  const trig = effectRows(fn({ buffs: [{ type: 'attackAfterFunction', name: 'Bonus Effect' }], svals: vals([970400]) }))[0];
  assert.deepEqual([trig.fixed, trig.levels], [null, null], 'un numéro interne ne s’affiche pas');
});

test('effectRows: probabilités', () => {
  const charm = effectRows(fn({ buffs: [{ type: 'donotAct', name: 'Charm' }], svals: [{ Rate: 700 }, { Rate: 1000 }] }))[0];
  assert.deepEqual(charm.levels, ['70 %', '']);
  const def = effectRows(fn({ buffs: [{ type: 'upDefence', name: 'DEF Up' }], svals: vals([220, 440], { Rate: 600 }) }))[0];
  assert.deepEqual([def.levels, def.chance], [['22 %', '44 %'], '60 %']);
});

test('effectRows: NP, dégâts par niveau, bonus et Overcharge', () => {
  const s = (corr) => [3000, 5000].map((Value) => ({ Rate: 1000, Value, Correction: corr }));
  const [dmg, special] = effectRows(fn({ funcType: 'damageNpIndividual', funcPopupText: 'None', svals: s(1500), svals2: s(1625) }), { np: true });
  assert.deepEqual([dmg.kind, dmg.levels, dmg.oc], ['damage', ['300 %', '500 %'], null]);
  assert.deepEqual([special.kind, special.levels, special.oc], ['special', null, ['× 1.5', '× 1.63']]);
});

test('effectRows: nombre d’utilisations selon l’Overcharge', () => {
  const s = (Count) => [{ Rate: 1000, Turn: 3, Count }];
  const e = effectRows(fn({ buffs: [{ type: 'specialInvincible', name: 'DEF' }], svals: s(1), svals2: s(2) }), { np: true })[0];
  assert.deepEqual([e.oc, e.count, e.turns], [['× 1', '× 2'], null, 3]);
});

test('fillText: trous des descriptions', () => {
  const f = [{ svals: vals([300, 500]) }];
  assert.equal(fillText('Up by {{1:Value:m}}% for yourself ', f), 'Up by 30 – 50% for yourself');
  assert.equal(fillText('Charged at {{1:Value:y}}%', [{ svals: vals([1000, 2000]) }]), 'Charged at 10 – 20%');
  assert.equal(fillText('Up {{1:Value:m}}%', []), 'Up ?%');
});

test('buildKit: amélioration = version actuelle ; NP par ascension tous gardés', () => {
  const sk = (num, name, priority) => ({ num, name, priority, detail: name, coolDown: [8, 6], functions: [] });
  const np = (num, name, priority, strengthStatus) => ({ num, name, priority, strengthStatus, card: '2', detail: name, functions: [fn({ funcType: 'damageNp' })], npDistribution: [50, 50] });
  const k = buildKit({ skills: [sk(2, 'B', 1), sk(1, 'A', 1), sk(1, 'A+', 2)], noblePhantasms: [np(1, 'Old', 101, 1), np(1, 'New', 102, 99)] });
  assert.deepEqual(k.skills.map((x) => [x.num, x.current.name, x.others.map((o) => o.name)]), [[1, 'A+', ['A']], [2, 'B', []]]);
  assert.deepEqual([k.nps.current.map((x) => [x.name, x.card, x.hits]), k.nps.others.map((x) => x.name)], [[['New', 'buster', 2]], ['Old']]);
  const m = buildKit({ noblePhantasms: [np(1, 'X', 101, 0), np(1, 'Y', 102, 0), np(98, 'X', 0, 0)] });
  assert.deepEqual([m.nps.current.map((x) => x.name), m.nps.others.length], [['Y', 'X'], 0]);
});

test('fetchKit: serveur NA ou JP, gardé en mémoire, erreur signalée', async () => {
  assert.match(kitUrl({ id: 5, naAvailable: false }), /\/JP\/servant\/5\?/);
  let n = 0;
  const ok = async () => { n++; return { ok: true, json: async () => ({}) }; };
  await fetchKit({ id: 5, naAvailable: true }, ok); await fetchKit({ id: 5, naAvailable: true }, ok);
  assert.equal(n, 1);
  await assert.rejects(fetchKit({ id: 6 }, async () => ({ ok: false, status: 500 })));
});

test('effectRows : nombre d\'utilisations qui varie avec le niveau (Append 5 Skill Reload)', () => {
  const counts = [1, 1, 1, 1, 1, 2, 2, 2, 2, 3];
  const f = fn({ buffs: [{ type: 'skillReload', name: 'Reduce Cooldown after Skill Use' }], funcTargetType: 'self', svals: counts.map((Count) => ({ Rate: 1000, Turn: -1, Count, Value: 1 })) });
  const e = effectRows(f)[0];
  assert.equal(e.count, null);
  assert.equal(e.fixed, null);
  assert.equal(e.levels.length, 10);
  assert.match(e.levels[0], /× 1$/);
  assert.match(e.levels[5], /× 2$/);
  assert.match(e.levels[9], /× 3$/);
});
