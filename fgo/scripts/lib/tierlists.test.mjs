import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAppMedia, parseGamePress, matchAppMedia, matchGamePress, mergeRanks } from './tierlists.mjs';

const li = (rarity, cls, card, alt) => `<li  data-rarity="${rarity}" data-class_2="${cls}" data-card="${card}" data-disp="1"><a href="/x"><img loading="lazy" src="/i.webp" alt="${alt}_アイコン" width="45"></a></li>`;
const AM = `<tr><th class="servant_rank" data-val="SSS">SSSランク</th></tr><tr><td><ul>${li(5, 'セイバー', 'BBAAQ', 'アルトリア')}</ul></td></tr>
<tr><th class="servant_rank" data-val="A+">A+ランク</th></tr><tr><td><ul>${li(5, 'キャスター', 'BAAAQ', 'キャストリア')}${li(4, 'セイバー', 'BBAAQ', 'セイバーオルタ')}${li(5, 'ランサー', 'BBAQQ', '水着スカディ')}<li  data-rarity="4" data-class_2="キャスター" data-card="BAAAQ"><img src="new_b.gif" alt="NEW_logo_アイコン" width="32"><a href="/y"><img loading="lazy"  src="/n.webp" alt="久遠寺有珠_アイコン"></a></li></ul></td></tr>`;

const servants = [
  { id: 2, name: 'Altria Pendragon', classGroup: 'saber', rarity: 5, deck: ['quick', 'arts', 'arts', 'buster', 'buster'], naAvailable: true },
  { id: 3, name: 'Altria Pendragon (Alter)', classGroup: 'saber', rarity: 4, deck: ['quick', 'arts', 'arts', 'buster', 'buster'], naAvailable: true },
  { id: 12, name: 'Gilgamesh', classGroup: 'archer', rarity: 5, deck: [], naAvailable: true },
  { id: 145, name: 'Gilgamesh', classGroup: 'caster', rarity: 4, deck: [], naAvailable: true },
  { id: 284, name: 'Altria Caster', classGroup: 'caster', rarity: 5, deck: ['quick', 'arts', 'arts', 'arts', 'buster'], naAvailable: true },
  { id: 386, name: 'Altria Caster', classGroup: 'berserker', rarity: 5, deck: [], naAvailable: false },
  { id: 311, name: 'Tam Lin Tristan', classGroup: 'archer', rarity: 4, deck: [], naAvailable: true },
];
const jpNames = new Map([[2, 'アルトリア・ペンドラゴン'], [3, 'アルトリア・ペンドラゴン〔オルタ〕'], [284, 'アルトリア・キャスター'], [386, 'アルトリア・キャスター']]);

test('parseAppMedia : rang courant, nom sans « _アイコン », classe et deck', () => {
  const e = parseAppMedia(AM);
  assert.equal(e.length, 5);
  assert.deepEqual(e[4], { rank: 'A+', name: '久遠寺有珠', rarity: 4, classGroup: 'caster', deck: 'BAAAQ' }, 'logo NEW avant le lien');
  assert.deepEqual(e[0], { rank: 'SSS', name: 'アルトリア', rarity: 5, classGroup: 'saber', deck: 'BBAAQ' });
  assert.equal(e[2].rank, 'A+');
});

test('matchAppMedia : surnoms (キャストリア, セイバーオルタ) via classe / rareté / deck ; servant absent ignoré', () => {
  const { ranks, unmatched } = matchAppMedia(parseAppMedia(AM), servants, jpNames);
  assert.equal(ranks.get(2), 'SSS');
  assert.equal(ranks.get(284), 'A+');
  assert.equal(ranks.get(3), 'A+');
  assert.deepEqual(unmatched, ['水着スカディ', '久遠寺有珠']);
});

test('parseGamePress + matchGamePress : rang courant, numéro de collection tiré de l icône, numéro inconnu mis de côté', () => {
  const head = (r) => `<div class="bg-white text-sm px-2  tablet:w-20
                        rounded-lg p-1 flex items-center justify-center font-bold">${r}</div>`;
  const card = (slug, icon) => `<div><a class="relative flex" data-discover="true" href="/c/servants/${slug}"><img loading="lazy" class="w-20" width="132" src="https://img.gamepress.gg/grandorder/${icon}_Icon.png?width=132&amp;height=144"/></a></div>`;
  const html = head('EX') + card('altria-caster', '284_Altria_Caster') + head('EX-') + card('altria-pendragon', '002_Altria_Pendragon')
    + head('B+') + card('baobhan-sith', '311_Baobhan_Sith') + card('nobody', '999_Nobody');
  const e = parseGamePress(html);
  assert.deepEqual(e.map((x) => `${x.rank}:${x.id}`), ['EX:284', 'EX-:2', 'B+:311', 'B+:999']);
  const { ranks, unmatched } = matchGamePress(e, servants);
  assert.equal(ranks.get(284), 'EX');
  assert.equal(ranks.get(2), 'EX-');
  assert.equal(ranks.get(311), 'B+');
  assert.deepEqual(unmatched, ['nobody']);
  assert.deepEqual(mergeRanks(new Map([[2, 'S']]), new Map([[2, 'A'], [12, 'B']])), { 2: { am: 'S', gp: 'A' }, 12: { gp: 'B' } });
});
