import { test } from 'node:test';
import { otherItems, resourceGroup as groupOf, RESOURCE_GROUPS as GROUPS } from './projects.mjs';
import { readFileSync } from 'node:fs';
import { setItem as putItem } from './collection.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { projectCost, sumCosts, itemList } from './projects.mjs';
import { PROJECT_DEFAULTS, emptyCollection, setProject, setProjectField, migrateFgoCollection } from './collection.mjs';

const data = JSON.parse(await readFile(new URL('../data/servant-mats.json', import.meta.url), 'utf8'));
const M = { id: 312, rarity: 5 }; // Tam Lin Lancelot

test('projectCost : de zéro à Nv 100 10/10/10', () => {
  const c = projectCost(data, M, null, PROJECT_DEFAULTS);
  assert.equal(c.exp, 20311500);
  assert.equal(c.embers, 209);
  assert.equal(c.grails, 5);
  assert.equal(c.items[7003], 17, 'Lancer Piece : 5 + 12');
  assert.equal(c.items[6999], 3, 'un Crystallized Lore par skill');
  assert.equal(c.items[6512], 24 + 3 * (12 + 24), 'Dragon Fang : ascension + 3 skills');
  const grailQp = data.grails[5].slice(0, 5).reduce((n, g) => n + g[0], 0);
  assert.equal(c.qp, 4400000 + 3 * 54400000 + grailQp);
  assert.equal(c.coins, 0);
});
test('projectCost : part de l\'état actuel', () => {
  const unit = { level: 90, skill1: 10, skill2: 9, skill3: 10, ascension: 0, grails: 0 };
  const c = projectCost(data, M, unit, PROJECT_DEFAULTS);
  assert.deepEqual(c.items, { 6999: 1 });
  assert.equal(c.exp, 20311500 - 12148500);
  assert.equal(c.grails, 5);
  assert.equal(projectCost(data, M, { ...unit, level: 94 }, PROJECT_DEFAULTS).grails, 3, 'Nv 94 = 2 graals déjà donnés');
  const done = projectCost(data, M, { level: 120, skill1: 10, skill2: 10, skill3: 10 }, PROJECT_DEFAULTS);
  assert.equal(done.done, true);
  assert.equal(done.qp, 0);
});
test('projectCost : appends (déblocage en pièces, puis matériaux)', () => {
  const unit = { level: 100, skill1: 10, skill2: 10, skill3: 10, append2: 9 };
  const c = projectCost(data, M, unit, { ...PROJECT_DEFAULTS, append1: 1, append2: 10 });
  assert.equal(c.coins, 120);
  assert.deepEqual(c.items, { 6999: 1 });
  assert.equal(c.done, false);
});
test('projectCost : rareté 4★, inconnu, total et ordre', () => {
  const four = projectCost(data, { id: 11, rarity: 4 }, { level: 80, skill1: 10, skill2: 10, skill3: 10 }, PROJECT_DEFAULTS);
  assert.equal(four.grails, 7);
  assert.equal(projectCost(data, { id: 99999, rarity: 5 }, null, PROJECT_DEFAULTS), null);
  const sum = sumCosts([four, four, null]);
  assert.equal(sum.grails, 14);
  assert.deepEqual(itemList(data, { 6999: 1, 6003: 2 }).map((x) => x.name), ['Gem of Lancer', 'Crystallized Lore']);
});
test('projets dans la collection : ajout, bornes, retrait, migration', () => {
  let c = setProject(emptyCollection(), 312, true);
  assert.deepEqual(c.projects['312'], PROJECT_DEFAULTS);
  c = setProjectField(c, 312, 'level', 500);
  assert.equal(c.projects['312'].level, 100);
  c = setProjectField(c, 312, 'append1', 10);
  assert.equal(setProject(c, 312, true), c, 'déjà là : objectif gardé');
  assert.deepEqual(migrateFgoCollection(JSON.parse(JSON.stringify(c))).projects, c.projects);
  assert.deepEqual(setProject(c, 312, false).projects, {});
  assert.deepEqual(migrateFgoCollection({}).projects, {});
});
test('parseAmount : suffixes, séparateurs, vide', async () => {
  const { parseAmount } = await import('./projects.mjs');
  assert.deepEqual(['120M', '1,5M', '1.5m', '300k', '1 200 000', '1,200,000', '42', '', 'abc', '-3'].map(parseAmount),
    [120e6, 1.5e6, 1.5e6, 300e3, 1200000, 1200000, 42, 0, 0, 0]);
});
test('inventaire : ajout, zéro = absent, clés inconnues refusées, migration', async () => {
  const { setItem } = await import('./collection.mjs');
  let c = setItem(setItem(emptyCollection(), 6512, '24'), 'qp', 5e6);
  assert.deepEqual(c.items, { 6512: 24, qp: 5e6 });
  assert.equal(setItem(c, 'x', 3), c);
  assert.deepEqual(migrateFgoCollection(JSON.parse(JSON.stringify(c))).items, c.items);
  c = setItem(c, 6512, 0);
  assert.deepEqual(c.items, { qp: 5e6 });
  assert.deepEqual(migrateFgoCollection({ items: { x: 1, 6503: -2, 6505: 7.9 } }).items, { 6505: 7 });
});
test('projectCost : Mash s\'arrête au Nv 90, sans graal ; aucun servant ne donne NaN', async () => {
  const mash = projectCost(data, { id: 1, rarity: 4 }, { level: 80 }, PROJECT_DEFAULTS);
  assert.deepEqual([mash.exp, mash.grails], [12148500 - 8532000, 0]);
  const servants = JSON.parse(await readFile(new URL('../data/servants.json', import.meta.url), 'utf8')).servants.filter((s) => data.servants[s.id]);
  for (const s of servants) for (const level of [1, 80, 120]) {
    const c = projectCost(data, s, { level }, { ...PROJECT_DEFAULTS, append1: 10 });
    for (const k of ['qp', 'exp', 'embers', 'grails']) assert.ok(Number.isFinite(c[k]), `${s.name} ${level} ${k}`);
  }
});
test('resourceGroup : chaque objet a son groupe', async () => {
  const { resourceGroup } = await import('./projects.mjs');
  const g = (id) => resourceGroup({ id: String(id), order: data.items[id]?.[2] });
  assert.deepEqual(['qp', 6999, 6003, 6512, 6501, 6506, 7003, 94000505].map(g), ['main', 'main', 'gems', 'bronze', 'silver', 'gold', 'pieces', 'event']);
});

test('ressources hors matériaux : sans doublon, rangées dans un groupe, enregistrables', () => {
  const list = otherItems();
  const mats = JSON.parse(readFileSync(new URL('../data/servant-mats.json', import.meta.url), 'utf8')).items;
  assert.equal(new Set(list.map((x) => x.id)).size, list.length);
  for (const x of list) {
    assert.ok(!mats[x.id], `${x.name} déjà dans les matériaux`);
    assert.ok(GROUPS.includes(groupOf(x)));
    assert.equal(putItem({ items: {} }, x.id, 31540).items[x.id], 31540);
  }
});

test('Crystallized Lore rangée avec QP, braises et graals', () => {
  assert.equal(groupOf({ id: '6999', order: 30299 }), 'main');
  assert.equal(groupOf({ id: 6999, order: 30299 }), 'main');
});

test('braises 5★ nécessaires, moins les braises 4★ en stock', async () => {
  const { embersNeeded } = await import('./projects.mjs');
  assert.equal(embersNeeded(97200 * 3), 3);
  assert.equal(embersNeeded(97200 * 3, 3), 2); // 3 braises 4★ = 1 braise 5★
  assert.equal(embersNeeded(97200, 10), 0);
  assert.equal(embersNeeded(100000, 0), 2);
});

test('spentCost + spendItems : retirer du stock ce qui a été dépensé', async () => {
  const { spentCost } = await import('./projects.mjs');
  const { spendItems } = await import('./collection.mjs');
  const before = { level: 90, skill1: 6, skill2: 6, skill3: 6 };
  const after = { ...before, skill1: 9 };
  const c = spentCost(data, M, before, after);
  const ref = projectCost(data, M, before, { level: 90, skill1: 9, skill2: 6, skill3: 6 });
  assert.deepEqual(c, ref);
  assert.ok(c.qp > 0 && Object.keys(c.items).length);
  assert.equal(spentCost(data, M, after, after).done, true, 'rien de dépensé');
  assert.equal(spentCost(data, M, after, before).done, true, 'baisser ne dépense rien');
  const [id, n] = Object.entries(c.items)[0];
  let col = emptyCollection();
  col = putItem(col, 'qp', c.qp + 5);
  col = putItem(col, id, n - 1);
  const next = spendItems(col, c);
  assert.equal(next.items.qp, 5);
  assert.equal(next.items[id], undefined, 'pas sous 0');
  assert.equal(spendItems(col, null), col);
});
