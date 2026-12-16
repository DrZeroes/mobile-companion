import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSecrets, matchSecrets, addSecrets } from './secrets.mjs';

const e = (n) => `{{TCGPocketCollection/Entry|collection=${n}\n|cards=x\n}}`;
const wiki = ['{{TCGPocketMission/Header}}', '! colspan="2" | Secret Mission', '|}', '{{TCGPocketCollection/Header|a=b}}', e('Untouched Forest'), e('Nighttime Festival'),
  '! colspan="3" | Secret Missions', e("Museum 1<br>''(since June)''"), e('Strange Ruins'), '|}', '{| class="old"', e('Museum 2'), '|}'].join('\n');

test('parseSecrets: seul le premier tableau de collections compte', () => {
  assert.deepEqual(parseSecrets(wiki), { regular: ['Untouched Forest', 'Nighttime Festival'], secret: ['Museum 1', 'Strange Ruins'] });
  assert.equal(parseSecrets('== Missions =='), null);
});

test('matchSecrets: fautes de frappe tolérées, inconnu laissé de côté', () => {
  const f = parseSecrets(wiki);
  const h = matchSecrets(['Untouched Forest', 'Nightime Festival', 'Museum 1', 'Tout autre chose'], f);
  assert.deepEqual([...h], [['Untouched Forest', false], ['Museum 1', true], ['Nightime Festival', false]]);
  assert.equal(matchSecrets(['Museum 1', 'Strange Ruin', 'Tout autre chose'], f).get('Tout autre chose'), false, 'toutes les secrètes attribuées');
});

test('addSecrets: valeurs précédentes gardées en cas de panne, extension sans tableau inchangée', async () => {
  const sets = [{ code: 'C1', releaseDate: '2026-10-29', name: { en: 'Dual Fusion' } }];
  const missions = [{ set: 'C1', name: 'Museum 1' }, { set: 'C1', name: 'Untouched Forest' }];
  const reply = (text) => async () => ({ ok: true, arrayBuffer: async () => new TextEncoder().encode(JSON.stringify({ parse: { wikitext: { '*': text } } })) });
  const done = await addSecrets(missions, [], sets, { fetchImpl: reply(wiki) });
  assert.deepEqual(done.map((m) => m.secret), [true, false]);
  const down = async () => { throw new Error('panne'); };
  assert.deepEqual(await addSecrets(missions, done, sets, { fetchImpl: down, wait: async () => {} }), done);
  assert.deepEqual(await addSecrets(missions, [], sets, { fetchImpl: reply('rien') }), missions);
});
