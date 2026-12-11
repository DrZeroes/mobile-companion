import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseThemedCollections, decode } from './missions.mjs';

const sets = [{ code: 'A1', name: { en: 'Genetic Apex' } }, { code: 'B4a', name: { en: 'Team Rocket’s Ambition' } }];
const card = (id, en) => ({ id, set: id.split('-')[0], number: Number(id.split('-')[1]), name: { en } });
const cards = [
  card('A1-001', 'Bulbasaur'), card('A1-227', 'Bulbasaur'), card('A1-033', 'Charmander'), card('A1-036', 'Charizard ex'),
  card('A1-100', 'Wooper'), card('A1-101', 'Paldean Wooper'), card('A1-120', 'Gengar'), card('A1-121', 'Mega Gengar ex'),
  card('B4a-075', 'Team Rocket\'s Tinkaton'), card('B4a-076', 'Team Rocket\'s Kecleon'), card('B4a-176', 'Team Rocket\'s Kecleon'),
];
const link = (folder, n, label) => `<a href="/tcgpocket/${folder}/${String(n).padStart(3, '0')}.shtml"><u>${n}\n\t\t - ${label} </u>\n\t\t</a><br />`;
const reward = (items) => `<td class="fooinfo" valign="top"><table align="left" valign="top">${items.map(([n, q]) => `<tr><td align="center"><img src="/x.png" alt="${n}" /></td><td>${n} * ${q}</td></tr>`).join('')}</table></td>\n\t </tr>`;
const row = (name, req, rew) => `<tr>\n\t\t<td class="cen">${name}</td>\n\t\t<td class="fooinfo">${req}</td>\n\t\t${rew}`;
const HTML = `<table><tr><td class="fooevo" colspan="5"><h2>Legend of the Silver Ocean</h2></td></tr>`
  + `<tr><td class="fooevo" colspan="5"><h2>Team Rocket's Ambition</h2></td></tr>`
  + row('Rocket Gang', `<b>Any of the Following 3 Cards</b>:<br />${link("teamrocket'sambition", 75, 'Tinkaton')}${link("teamrocket'sambition", 76, 'Kecleon')}${link("teamrocket'sambition", 176, 'Kecleon')}`, reward([['Shop Ticket', 2]]))
  + `<tr><td class="fooevo" colspan="5"><h2>Genetic Apex</h2></td></tr>`
  + row('First Choice', 'Any Bulbasaur<br />Any Charmander<br />', reward([['Wonder Hourglass', 12], ['Emblem Ticket (Genetic Apex)', 1]]))
  + row('Pok&eacute;mon Mix', 'Any Wooper<br />Any Mega Gengar ex card<br />Collect any 2 Star or 3 Star Card<br />', reward([['Pack Hourglass', 3]]))
  + row('Fire', `Collect any 1 for the following<br />${link('geneticapex', 33, 'Charmander')}${link('geneticapex', 36, 'Charizard ex')}`, reward([['Shop Ticket', 1]]))
  + row('Many', `${link('geneticapex', 1, 'Bulbasaur').replace('<br />', '')} * 99<br />`, reward([['Shop Ticket', 1]]))
  + '</table>';

test('parseThemedCollections : extensions, « Any X », groupes par nom, n parmi, quantité, texte, récompenses', () => {
  const { missions, unknownSets } = parseThemedCollections(HTML, sets, cards);
  assert.deepEqual(unknownSets, ['Legend of the Silver Ocean']);
  assert.deepEqual(missions.map((m) => `${m.set}:${m.name}`), ['B4a:Rocket Gang', 'A1:First Choice', 'A1:Pokémon Mix', 'A1:Fire', 'A1:Many']);
  assert.deepEqual(missions[0].reqs, [{ kind: 'one', ids: ['B4a-075'] }, { kind: 'one', ids: ['B4a-076', 'B4a-176'] }], 'chaque nom requis, une de ses versions');
  assert.deepEqual(missions[0].rewards, [{ item: 'Shop Ticket', qty: 2 }]);
  assert.deepEqual(missions[1].reqs, [{ kind: 'one', label: 'Bulbasaur', ids: ['A1-001', 'A1-227'] }, { kind: 'one', label: 'Charmander', ids: ['A1-033'] }]);
  assert.deepEqual(missions[1].rewards[1], { item: 'Emblem Ticket (Genetic Apex)', qty: 1 });
  assert.deepEqual(missions[2].reqs, [
    { kind: 'one', label: 'Wooper', ids: ['A1-100', 'A1-101'] },
    { kind: 'one', label: 'Mega Gengar ex', ids: ['A1-121'] },
    { kind: 'text', text: 'Collect any 2 Star or 3 Star Card' },
  ]);
  assert.deepEqual(missions[3].reqs, [{ kind: 'count', n: 1, ids: ['A1-033', 'A1-036'] }]);
  assert.deepEqual(missions[4].reqs, [{ kind: 'qty', qty: 99, ids: ['A1-001'] }]);
  assert.equal(decode('Pok&#233;mon &amp; co'), 'Pokémon & co');
});
