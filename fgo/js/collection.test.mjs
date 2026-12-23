import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FATEGC_FIELDS, SERVANT_DEFAULTS, emptyCollection, clampField, normGoal, normServant,
  migrateFgoCollection, addServant, removeServant, setServantField, setGoal,
  setWanted, setWantedPriority, setWantedNote, setCe, removeCe, ownedIds, setMysticCode, setCommandCode,
} from './collection.mjs';

test('FATEGC_FIELDS : 18 champs dans l\'ordre fategc', () => {
  assert.deepEqual(FATEGC_FIELDS, [
    'level', 'npLevel', 'bond', 'hpFou', 'atkFou', 'skill1', 'skill2', 'skill3',
    'append1', 'append2', 'append3', 'append4', 'append5', 'card1', 'card2', 'card3', 'card4', 'card5',
  ]);
});
test('emptyCollection', () => {
  assert.deepEqual(emptyCollection('2026-12-01'), {
    version: 1, updated: '2026-12-01', servants: {}, wanted: {}, ces: {}, grands: {}, grandIdeas: {}, projects: {}, items: {}, duels: {}, mysticCodes: {}, commandCodes: {}, classScore: {}, fategc: null,
  });
});
test('clampField : bornes, défauts, pas de 20 pour les cartes', () => {
  assert.equal(clampField('npLevel', 9), 5);
  assert.equal(clampField('npLevel', 0), 1);
  assert.equal(clampField('level', 121), 120);
  assert.equal(clampField('skill2', 'abc'), 1);
  assert.equal(clampField('append4', -3), 0);
  assert.equal(clampField('bond', 15.7), 15);
  assert.equal(clampField('hpFou', 3500), 3000);
  assert.equal(clampField('card1', 250), 240);
  assert.equal(clampField('card3', 999), 500);
  assert.equal(clampField('ascension', 7), 4);
  assert.equal(clampField('grails', 3), 3);
});
test('normGoal : null ou 18 champs clampés', () => {
  assert.equal(normGoal(null), null);
  assert.equal(normGoal('x'), null);
  const g = normGoal({ level: 130, skill1: 10, card2: 230, extra: 1 });
  assert.deepEqual(Object.keys(g), FATEGC_FIELDS);
  assert.equal(g.level, 120);
  assert.equal(g.skill1, 10);
  assert.equal(g.skill3, 1);
  assert.equal(g.card2, 220);
});
test('normServant : défauts + champs propres', () => {
  assert.deepEqual(normServant({}), SERVANT_DEFAULTS);
  const s = normServant({ npLevel: 3, costumes: [800130, '800130', 'x', 800140], date: '2026-11-30', ascension: 4 });
  assert.equal(s.npLevel, 3);
  assert.deepEqual(s.costumes, [800130, 800140]);
  assert.equal(s.date, '2026-11-30');
  assert.equal(normServant({ date: '30/11/2026' }).date, null);
  assert.equal(s.ascension, 4);
});
test('migrateFgoCollection : tolère null et formes partielles', () => {
  const empty = migrateFgoCollection(null);
  assert.deepEqual(Object.keys(empty), ['version', 'updated', 'servants', 'wanted', 'ces', 'grands', 'grandIdeas', 'projects', 'items', 'duels', 'mysticCodes', 'commandCodes', 'classScore', 'fategc']);
  const m = migrateFgoCollection({
    servants: { 413: { npLevel: 3, skill1: 12 } },
    wanted: { 444: { priority: 'urgent', note: 5 }, 10: true },
    ces: { 191: { mlb: 1, copies: 0 } },
    fategc: { version: 'fategc-0.6.0' },
  });
  assert.equal(m.version, 1);
  assert.equal(m.servants['413'].skill1, 10);
  assert.equal(m.servants['413'].level, 1);
  assert.deepEqual(m.wanted['444'], { priority: 'normal', note: '' });
  assert.deepEqual(m.wanted['10'], { priority: 'normal', note: '' });
  assert.deepEqual(m.ces['191'], { mlb: true, lb: 4, level: null, copies: 1, date: null });
  assert.deepEqual(m.fategc, { version: 'fategc-0.6.0' });
  assert.equal(migrateFgoCollection({ fategc: 'x' }).fategc, null);
});
test('addServant / removeServant : immuables, ids nombre ou chaîne', () => {
  const c0 = emptyCollection('2026-12-01');
  const c1 = addServant(c0, 413, '2026-12-02');
  assert.deepEqual(c0.servants, {});
  assert.deepEqual(c1.servants['413'], { ...SERVANT_DEFAULTS, date: '2026-12-02' }, 'date d’invocation = jour de l’ajout');
  assert.equal(addServant(c1, '413'), c1, 'déjà possédé → même objet');
  const c2 = removeServant(c1, '413');
  assert.deepEqual(c2.servants, {});
  assert.ok('413' in c1.servants);
});
test('setServantField : clampe, ignore champ inconnu / servant absent', () => {
  const c1 = addServant(emptyCollection(), 1);
  const c2 = setServantField(c1, 1, 'card1', 130);
  assert.equal(c2.servants['1'].card1, 120);
  assert.equal(c1.servants['1'].card1, 0);
  assert.equal(setServantField(c1, 1, 'hack', 5), c1);
  assert.equal(setServantField(c1, 99, 'level', 5), c1);
  assert.deepEqual(setServantField(c1, 1, 'costumes', [800130]).servants['1'].costumes, [800130]);
  assert.equal(setServantField(c1, 1, 'date', '2026-12-01').servants['1'].date, '2026-12-01');
});
test('setGoal : pose ou efface un objectif', () => {
  const c1 = addServant(emptyCollection(), 1);
  const c2 = setGoal(c1, 1, { skill1: 10, skill2: 10, skill3: 10 });
  assert.equal(c2.servants['1'].goal.skill2, 10);
  assert.equal(setGoal(c2, 1, null).servants['1'].goal, null);
  assert.equal(setGoal(c1, 99, {}), c1);
});
test('wishlist : setWanted / priorité / note', () => {
  let c = setWanted(emptyCollection(), 444, true);
  assert.deepEqual(c.wanted['444'], { priority: 'normal', note: '' });
  c = setWantedPriority(c, 444, 'high');
  c = setWantedNote(c, 444, 'banner du 20/12');
  assert.deepEqual(c.wanted['444'], { priority: 'high', note: 'banner du 20/12' });
  assert.equal(setWantedPriority(c, 444, 'urgent').wanted['444'].priority, 'high', 'valeur invalide ignorée');
  assert.equal(setWanted(c, 444, true), c, 'déjà voulu → même objet');
  assert.deepEqual(setWanted(c, 444, false).wanted, {});
});
test('CE : setCe crée puis fusionne, removeCe', () => {
  let c = setCe(emptyCollection(), 191, {});
  assert.deepEqual(c.ces['191'], { mlb: false, lb: 0, level: null, copies: 1, date: null });
  c = setCe(c, 191, { mlb: true, copies: 3 });
  assert.deepEqual(c.ces['191'], { mlb: true, lb: 4, level: null, copies: 3, date: null });
  assert.equal(setCe(c, 191, { copies: 0 }).ces['191'].copies, 1);
  assert.deepEqual(removeCe(c, 191).ces, {});
});
test('ownedIds : Set de chaînes', () => {
  const c = addServant(addServant(emptyCollection(), 1), 413);
  assert.deepEqual([...ownedIds(c)].sort(), ['1', '413']);
});
test('SERVANT_DEFAULTS.costumes gelé, chaque servant a son propre tableau', () => {
  assert.ok(Object.isFrozen(SERVANT_DEFAULTS.costumes));
  const c = addServant(addServant(emptyCollection(), 1), 2);
  assert.notEqual(c.servants['1'].costumes, c.servants['2'].costumes);
  assert.notEqual(c.servants['1'].costumes, SERVANT_DEFAULTS.costumes);
});

test('setFields : skills ou appends à une même valeur bornée, le reste intact', async () => {
  const { setFields, SKILL_FIELDS, APPEND_FIELDS } = await import('./collection.mjs');
  const c = setServantField(addServant(emptyCollection('2026-12-01'), 413, '2026-12-01'), 413, 'level', 90);
  const m = setFields(c, 413, SKILL_FIELDS, 9);
  for (const f of SKILL_FIELDS) assert.equal(m.servants['413'][f], 9);
  for (const f of APPEND_FIELDS) assert.equal(m.servants['413'][f], 0);
  assert.equal(m.servants['413'].level, 90);
  const a = setFields(c, 413, APPEND_FIELDS, 42);
  for (const f of APPEND_FIELDS) assert.equal(a.servants['413'][f], 10, 'borné à 10');
  assert.equal(setFields(c, 413, SKILL_FIELDS, 0).servants['413'].skill1, 1, 'skill min 1');
  assert.equal(setFields(c, 999, SKILL_FIELDS, 10), c, 'servant absent → inchangé');
});

test('maxLevel : niveau max sans graal par rareté', async () => {
  const { maxLevel } = await import('./collection.mjs');
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(maxLevel), [65, 60, 65, 70, 80, 90]);
});

test('bornes : Fou ≤ 3000 (JP, août 2026), niveau ≤ 120, lien ≤ 15, cartes ≤ 500, NP ≥ 1', async () => {
  const { setFields } = await import('./collection.mjs');
  const c = addServant(emptyCollection('2026-12-02'), 1, '2026-12-02');
  const f = setFields(c, 1, ['hpFou', 'atkFou'], 5000).servants['1'];
  assert.deepEqual([f.hpFou, f.atkFou], [3000, 3000]);
  const u = (k, v) => setServantField(c, 1, k, v).servants['1'][k];
  assert.deepEqual([u('level', 999), u('bond', 99), u('card1', 777), u('npLevel', -3)], [120, 15, 500, 1]);
});

test('CE : limit break, niveau, date bornés ; addCe datée ; ancien « mlb » converti', async () => {
  const { addCe } = await import('./collection.mjs');
  let c = addCe(emptyCollection(), 34, '2026-12-03');
  assert.deepEqual(c.ces['34'], { mlb: false, lb: 0, level: null, copies: 1, date: '2026-12-03' });
  c = setCe(c, 34, { lb: 9, level: 250, copies: 500 });
  assert.deepEqual(c.ces['34'], { mlb: true, lb: 4, level: 100, copies: 99, date: '2026-12-03' });
  c = setCe(c, 34, { lb: 2, level: 0, date: 'hier' });
  assert.deepEqual(c.ces['34'], { mlb: false, lb: 2, level: 1, copies: 99, date: null });
  assert.equal(setCe(c, 34, { mlb: false }).ces['34'].lb, 2, 'décocher MLB garde un LB partiel');
  assert.equal(setCe(c, 34, { level: '' }).ces['34'].level, null);
  assert.equal(migrateFgoCollection({ ces: { 5: { mlb: true } } }).ces['5'].lb, 4);
});
test('Grands : un seul par classe, réservé aux servants possédés', async () => {
  const { setGrand, isGrand } = await import('./collection.mjs');
  let c = addServant(addServant(emptyCollection(), 2), 8);
  assert.equal(setGrand(c, 99, 'saber', true), c, 'non possédé → refusé');
  c = setGrand(c, 2, 'saber', true);
  assert.equal(isGrand(c, 2, 'saber'), true);
  c = setGrand(c, 8, 'saber', true);
  assert.deepEqual(c.grands, { saber: '8' }, 'remplace le précédent');
  assert.equal(setGrand(c, 2, 'saber', false), c, 'décocher un autre ne change rien');
  assert.deepEqual(migrateFgoCollection(JSON.parse(JSON.stringify(c))).grands, { saber: '8' });
  assert.deepEqual(setGrand(c, 8, 'saber', false).grands, {});
  assert.deepEqual(removeServant(c, 8).grands, {}, 'servant retiré → titre retiré');
  assert.deepEqual(migrateFgoCollection({ servants: { 2: {} } }).grands, {}, 'ancienne sauvegarde');
});
test('Grands envisagés : plusieurs par classe, possédés ou non ; choisi → plus envisagé', async () => {
  const { setGrand, setGrandIdea, isGrandIdea } = await import('./collection.mjs');
  let c = addServant(emptyCollection(), 70);
  for (const id of [70, 312, 128]) c = setGrandIdea(c, id, true);
  assert.deepEqual(migrateFgoCollection(JSON.parse(JSON.stringify(c))).grandIdeas, { 70: true, 128: true, 312: true });
  assert.deepEqual(Object.keys(c.servants), ['70'], 'envisager n\'ajoute pas le servant');
  c = setGrand(c, 70, 'lancer', true);
  assert.deepEqual([isGrandIdea(c, 70), isGrandIdea(c, 312), c.grands.lancer], [false, true, '70']);
  assert.deepEqual(setGrandIdea(c, 312, false).grandIdeas, { 128: true });
  assert.deepEqual(migrateFgoCollection({ grandIdeas: { x: true, 5: false } }).grandIdeas, {});
});
test('wishlist par paliers : ajout direct, valeurs gardées à la lecture', async () => {
  const { setWantedTier } = await import('./collection.mjs');
  let c = setWantedTier(emptyCollection(), 12, 'a');
  assert.equal(c.wanted['12'].priority, 'a');
  c = setWantedTier(c, 12, 'c');
  assert.equal(migrateFgoCollection(JSON.parse(JSON.stringify(c))).wanted['12'].priority, 'c');
  assert.equal(setWantedTier(c, 13, 'zzz'), c);
});
test('moveCopiesToLevel : niveaux tapés dans Exemplaires', async () => {
  const { misplacedCeLevels, moveCopiesToLevel } = await import('./collection.mjs');
  const c = migrateFgoCollection({ ces: {
    1: { lb: 4, copies: 80 }, 2: { lb: 4, copies: 5 }, 3: { lb: 4, copies: 100 }, 4: { lb: 2, copies: 55, level: 54 }, 7: { lb: 4, copies: 7, level: 80 }, 8: { lb: 4, copies: 3, level: 1 }, 5: { lb: 0 }, 6: { lb: 4, copies: 90 },
  } });
  assert.deepEqual(misplacedCeLevels(c, 6), ['1', '3', '4', '6']);
  const n = moveCopiesToLevel(c, [...misplacedCeLevels(c, 6), '999'], (id) => (id === '3' ? 100 : 80));
  const pick = (x) => Object.fromEntries(Object.entries(x.ces).map(([id, v]) => [id, [v.level, v.copies, v.lb]]));
  assert.deepEqual(pick(n), { 1: [80, 1, 4], 2: [null, 5, 4], 3: [100, 1, 4], 4: [55, 1, 2], 5: [null, 1, 0], 6: [80, 1, 4], 7: [80, 7, 4], 8: [1, 3, 4] });
  assert.deepEqual(pick(moveCopiesToLevel(c, ['2']))[2], [5, 1, 4]);
});
test('projet : objectif jamais sous l’état actuel ; retrait annulable', async () => {
  const { setProject, setProjectField, projectTarget, restoreProject } = await import('./collection.mjs');
  let c = migrateFgoCollection({ servants: { 68: { level: 105, skill1: 8, append1: 4 } } });
  c = setProject(c, 68, true);
  assert.deepEqual([projectTarget(c, 68).level, projectTarget(c, 68).append1, projectTarget(c, 68).append2], [105, 4, 0]);
  c = setProjectField(c, 68, 'skill1', 3);
  assert.equal(c.projects['68'].skill1, 8);
  c = setProjectField(c, 68, 'skill2', 9);
  const saved = c.projects['68'];
  assert.deepEqual(restoreProject(setProject(c, 68, false), 68, saved).projects['68'], saved);
  c = setServantField(c, 68, 'skill2', 10); // le servant a progressé depuis
  assert.equal(projectTarget(c, 68).skill2, 10);
  assert.equal(setProjectField(setProject(emptyCollection(), 108, true), 108, 'skill1', 1).projects['108'].skill1, 1, 'non possédé : libre');
  assert.equal(projectTarget(c, 999), null);
});

test('Mystic Codes : niveau borné 1-10, retrait, migration', () => {
  let c = setMysticCode(emptyCollection(), 20, 7);
  assert.deepEqual(c.mysticCodes, { 20: { level: 7 } });
  c = setMysticCode(c, 20, 42);
  assert.equal(c.mysticCodes['20'].level, 10);
  c = setMysticCode(c, 30, 'x');
  assert.equal(c.mysticCodes['30'].level, 1);
  c = setMysticCode(c, 20, null);
  assert.deepEqual(Object.keys(c.mysticCodes), ['30']);
  assert.deepEqual(migrateFgoCollection({ mysticCodes: { 20: { level: 0 }, abc: { level: 3 }, 40: null } }).mysticCodes, { 20: { level: 1 } });
  assert.deepEqual(migrateFgoCollection({}).mysticCodes, {});
});

test('Command Codes : exemplaires bornés 1-99, retrait, migration', () => {
  let c = setCommandCode(emptyCollection(), 8400010, 2);
  assert.deepEqual(c.commandCodes, { 8400010: 2 });
  c = setCommandCode(c, 8400010, 500);
  assert.equal(c.commandCodes['8400010'], 99);
  c = setCommandCode(c, 8400010, 0);
  assert.deepEqual(c.commandCodes, {});
  assert.deepEqual(setCommandCode(emptyCollection(), 5, null).commandCodes, {});
  assert.deepEqual(migrateFgoCollection({ commandCodes: { 5: 3, abc: 2, 6: 0, 7: 'x' } }).commandCodes, { 5: 3 });
  assert.deepEqual(migrateFgoCollection({}).commandCodes, {});
});
