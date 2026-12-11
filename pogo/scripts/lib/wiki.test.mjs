import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitParams, plain, parseAvailability, matchForm, applyReleases } from './wiki.mjs';

const RATTATA = `==Availability==
* {{Trivia/Release|July|6|2016|the game launch|along=t}}
* {{Trivia/Shiny Release|February|26|2019|[[Pokémon Day 2019]]}}
* {{Trivia/Shadow Release|July|22|2019}}
* {{Trivia/Release|June|23|2018|5=Alolan Rattata}}
* {{Trivia/Shiny Release|June|28|2019|the [[3rd Anniversary]]|Alolan Rattata}}
* {{Trivia/Shadow Release|April|3|2022|[[All-Hands Rocket Retreat]]|Alolan Rattata}}
** {{Trivia/Shadow Shiny Release|March|3|2026|[[Memories in Motion]]|Alolan Rattata}}`;
const PIKACHU = `{{Trivia/Release|October|17|2019|[[Halloween 2019]]|event=t|Halloween Pikachu}}
{{Trivia/Shiny Release|the same day|5=Halloween Pikachu}}
{{Trivia/Release|July|6|2016|the game launch|along=t}}
{{Trivia/Shiny Release|March|23|2016|[[Pikachu Day|Pika]]}}
{{Trivia/Dynamax Release|September|10|2024|[[GO Big]]}}`;
const PIKACHU_WITH_UNRELEASED = `${PIKACHU}
* {{Trivia/Unreleased|Pikachu in a future costume}}`;
const MEW = `{{Trivia/Release|March|30|2018|[[A Mythical Discovery]]|through=t}}
{{Trivia/Untradable}}`;

test('splitParams / plain : liens et modèles imbriqués', () => {
  assert.deepEqual(splitParams('a|[[b|c]]|{{x|y}}|5=d'), ['a', '[[b|c]]', '{{x|y}}', '5=d']);
  assert.equal(plain('the [[3rd Anniversary]] et [[6th Anniversary#Battle|Battle Weekend]]'), 'the 3rd Anniversary et Battle Weekend');
});

test('parseAvailability : espèce, forme, « the same day », non échangeable, pas sorti', () => {
  const r = parseAvailability(RATTATA);
  assert.deepEqual(r.base, { released: '2016-07-06', event: 'the game launch', shiny: '2019-02-26', shadow: '2019-07-22', dynamax: null, gmax: null });
  assert.deepEqual(r.forms.get('Alolan Rattata'), { released: '2018-06-23', shiny: '2019-06-28', shadow: '2022-04-03', dynamax: null, gmax: null });
  const p = parseAvailability(PIKACHU);
  assert.equal(p.forms.get('Halloween Pikachu').shiny, '2019-10-17');
  assert.equal(p.base.dynamax, '2024-09-10');
  assert.equal(p.base.shadow, null);
  assert.equal(parseAvailability(MEW).untradable, true);
  assert.equal(parseAvailability('* {{Trivia/Unreleased}}').unreleased, true);
});

test('matchForm : mêmes mots hors nom d’espèce, sinon null', () => {
  const c = [{ key: '351-SUNNY', name: { en: 'Castform (Sunny Form)' } }, { key: '351-RAINY', name: { en: 'Castform (Rainy Form)' } }];
  assert.equal(matchForm('Sunny Castform', 'Castform', c), '351-SUNNY');
  assert.equal(matchForm('Alolan Rattata', 'Rattata', [{ key: '19-ALOLA', name: { en: 'Alolan Rattata' } }]), '19-ALOLA');
  assert.equal(matchForm('Halloween Castform', 'Castform', c), null);
});

test('applyReleases : forme, costume (sans obscur / Dynamax), non échangeable, pas sorti', () => {
  const e = (key, dex, form, formKind, en) => ({ key, dex, form, formKind, name: { en } });
  const entries = [
    e('19', 19, null, 'base', 'Rattata'), e('19-ALOLA', 19, 'ALOLA', 'regional', 'Alolan Rattata'),
    e('25', 25, null, 'base', 'Pikachu'), e('25-HOLIDAY_2016', 25, 'HOLIDAY_2016', 'costume', 'Pikachu (Holiday 2016)'),
    e('151', 151, null, 'base', 'Mew'), e('493', 493, null, 'base', 'Arceus'), e('999', 999, null, 'base', 'Inconnu'),
  ];
  const names = new Map([[19, 'Rattata'], [25, 'Pikachu'], [151, 'Mew'], [493, 'Arceus'], [999, 'Inconnu']]);
  const pages = new Map([['Rattata', RATTATA], ['Pikachu', PIKACHU_WITH_UNRELEASED], ['Mew', MEW], ['Arceus', '{{Trivia/Unreleased}}']]);
  assert.equal(applyReleases(entries, names, pages), 4);
  const [rat, alola, pika, pikaCostume, mew, arceus, unknown] = entries;
  assert.equal(rat.rel.shadow, '2019-07-22');
  assert.equal(alola.rel.released, '2018-06-23');
  assert.equal(pika.rel.released, '2016-07-06', 'un costume à venir ne rend pas l’espèce « pas sortie »');
  assert.equal(pika.rel.dynamax, '2024-09-10');
  assert.equal(pikaCostume.rel.dynamax, null);
  assert.equal(pikaCostume.rel.shiny, '2016-03-23');
  assert.equal(mew.rel.untradable, true);
  assert.equal(arceus.rel.released, null);
  assert.equal(unknown.rel, undefined);
  const lyc = [e('745', 745, null, 'base', 'Lycanroc')];
  applyReleases(lyc, new Map([[745, 'Lycanroc']]), new Map([['Lycanroc', '{{Trivia/Release|March|1|2022|x|Midday Form Lycanroc}}\n{{Trivia/Shiny Release|March|1|2022}}']]));
  assert.deepEqual([lyc[0].rel.released, lyc[0].rel.shiny], ['2022-03-01', '2022-03-01'], 'sortie par forme seulement');
});
