import test from 'node:test';
import assert from 'node:assert/strict';
import { parseNames, rangeOf, fetchWikiNames, applyWikiNames, isJapanese } from './wiki-names.mjs';

const row = (title, alt) => `<td><a href="/wiki/x" title="${title}"><img alt="${alt}" src="y" /></a></td><td><a title="${title}">z</a></td>`;
const html = [row('Himiko &amp; Iyo', 'S484A1Icon'), row('Saika Magoichi (Rider)', 'S485A1Icon'), row('松永久秀', 'S486A1Icon'), row('Dynamite Riky&#363;', 'S487A1Icon')].join('\n');

test('parseNames: numéro → nom, entités décodées, classe retirée, noms japonais ignorés', () => {
  assert.deepEqual([...parseNames(html, 'servants')], [[484, 'Himiko & Iyo'], [485, 'Saika Magoichi'], [487, 'Dynamite Rikyū']]);
  assert.deepEqual([...parseNames(row('Double Sweet', 'CEIcon2551'), 'ces')], [[2551, 'Double Sweet']]);
});

test('rangeOf: tranches de 100', () => {
  assert.deepEqual([1, 100, 101, 487, 2700].map(rangeOf), ['1-100', '1-100', '101-200', '401-500', '2601-2700']);
});

test('fetchWikiNames: une requête par tranche, erreur si la page manque', async () => {
  const urls = [];
  const ok = async (u) => { urls.push(u); return { ok: true, json: async () => ({ parse: { text: { '*': html } } }) }; };
  assert.equal((await fetchWikiNames('servants', [484, 487], { fetchImpl: ok })).get(484), 'Himiko & Iyo');
  assert.equal(urls.length, 1);
  await assert.rejects(fetchWikiNames('servants', [484], { fetchImpl: async () => ({ ok: true, json: async () => ({ error: {} }) }) }));
});

test('applyWikiNames: seul un nom encore japonais est remplacé', () => {
  const names = new Map([[1, 'Wiki One'], [2, 'Wiki Two']]);
  assert.deepEqual(applyWikiNames([{ id: 1, name: 'Official' }, { id: 2, name: 'ダイダロス' }, { id: 3, name: '利休' }], names), [
    { id: 1, name: 'Official' }, { id: 2, name: 'Wiki Two', nameJP: 'ダイダロス' }, { id: 3, name: '利休' }]);
  assert.equal(isJapanese('Daedalus'), false);
});
