import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAppMedia, parseGameGuide, matchAppMedia, matchGameGuide, mergeRanks } from './tierlists.mjs';

const li = (rarity, cls, card, alt) => `<li  data-rarity="${rarity}" data-class_2="${cls}" data-card="${card}" data-disp="1"><a href="/x"><img loading="lazy" src="/i.webp" alt="${alt}_アイコン" width="45"></a></li>`;
const AM = `<tr><th class="servant_rank" data-val="SSS">SSSランク</th></tr><tr><td><ul>${li(5, 'セイバー', 'BBAAQ', 'アルトリア')}</ul></td></tr>
<tr><th class="servant_rank" data-val="A+">A+ランク</th></tr><tr><td><ul>${li(5, 'キャスター', 'BAAAQ', 'キャストリア')}${li(4, 'セイバー', 'BBAAQ', 'セイバーオルタ')}${li(5, 'ランサー', 'BBAQQ', '水着スカディ')}</ul></td></tr>`;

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
  assert.equal(e.length, 4);
  assert.deepEqual(e[0], { rank: 'SSS', name: 'アルトリア', rarity: 5, classGroup: 'saber', deck: 'BBAAQ' });
  assert.equal(e[2].rank, 'A+');
});

test('matchAppMedia : surnoms (キャストリア, セイバーオルタ) via classe / rareté / deck ; servant absent ignoré', () => {
  const { ranks, unmatched } = matchAppMedia(parseAppMedia(AM), servants, jpNames);
  assert.equal(ranks.get(2), 'SSS');
  assert.equal(ranks.get(284), 'A+');
  assert.equal(ranks.get(3), 'A+');
  assert.deepEqual(unmatched, ['水着スカディ']);
});

test('parseGameGuide + matchGameGuide : homonymes par suffixe de classe, version d origine, alias NA, entités HTML', () => {
  const row = (r, names) => `<div class="tier-row"><div class="tier-label w-14" style="x">${r}</div><div class="tier-items grid">${names.map((n) => `<img src="a.webp" alt="${n}"/>`).join('')}</div></div>`;
  const html = row('S', ['Altria Caster', 'Gilgamesh (Caster)']) + row('A', ['Gilgamesh', 'Baobhan Sith', 'Unknown Hero &amp; Co']);
  const e = parseGameGuide(html);
  assert.deepEqual(e.map((x) => x.rank + ':' + x.name), ['S:Altria Caster', 'S:Gilgamesh (Caster)', 'A:Gilgamesh', 'A:Baobhan Sith', 'A:Unknown Hero & Co']);
  const { ranks, unmatched } = matchGameGuide(e, servants);
  assert.equal(ranks.get(284), 'S', 'homonyme : celui sorti en NA');
  assert.equal(ranks.get(386), undefined);
  assert.equal(ranks.get(145), 'S');
  assert.equal(ranks.get(12), 'A');
  assert.equal(ranks.get(311), 'A');
  assert.deepEqual(unmatched, ['Unknown Hero & Co']);
  assert.deepEqual(mergeRanks(new Map([[2, 'S']]), new Map([[2, 'A'], [12, 'B']])), { 2: { am: 'S', gg: 'A' }, 12: { gg: 'B' } });
});
