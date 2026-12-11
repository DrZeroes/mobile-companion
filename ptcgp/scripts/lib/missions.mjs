// ptcgp/scripts/lib/missions.mjs - missions de collection (« Themed Collections », secrètes ou non) lues sur Serebii,
// rattachées aux cartes du catalogue. Pur, sans réseau.
//
// Prérequis (req) — chacun est rempli par des cartes de la collection :
//   { kind: 'one', label?, ids }        une carte parmi ids (« Any Pikachu », « Any of the Following 3 Cards », carte précise)
//   { kind: 'count', n, ids }           n cartes différentes parmi ids (« Collect any 5 for the following »)
//   { kind: 'qty', qty, ids }           qty exemplaires d'une carte (« Gimmighoul * 99 »)
//   { kind: 'text', text }              condition non analysée (« Collect all 75 4 Diamond ex Cards »…)
// Récompenses : { item, qty } (objets), { card } (carte offerte), { text } (icône, autre).

export const SEREBII_URL = 'https://www.serebii.net/tcgpocket/themedcollections.shtml';

const ENT = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', eacute: 'é', nbsp: ' ', rsquo: '’', lsquo: '‘' };
export const decode = (s) => String(s)
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&([a-z]+);/gi, (m, k) => ENT[k.toLowerCase()] ?? m);
const text = (html) => decode(String(html).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const norm = (s) => decode(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
// Espèce d'une carte : « Pikachu ex » → pikachu, « Mega Mewtwo ex » → mewtwo.
const noEx = (name) => norm(String(name).replace(/\s+ex$/i, ''));
// « Any Pikachu » : Pikachu, Pikachu ex ; « Any Wooper » : aussi Paldean Wooper ; « Any Mega Gengar » : seulement la Méga.
const speciesMatch = (cardName, wanted) => {
  const c = noEx(cardName); const w = noEx(wanted);
  return c === w || c.endsWith(w) || norm(String(cardName).replace(/\s+ex$/i, '').replace(/^Mega\s+/i, '')) === w;
};

// sets : [{ code, name: { en } | string }] ; cards : [{ id, set, number, name: { en } }].
export function parseThemedCollections(html, sets, cards) {
  const setByName = new Map(sets.map((s) => [norm(s.name?.en ?? s.name), s.code]));
  const cardIds = new Set(cards.map((c) => c.id));
  const bySet = new Map();
  for (const c of cards) { if (!bySet.has(c.set)) bySet.set(c.set, []); bySet.get(c.set).push(c); }
  const idOf = (folder, num) => {
    const code = setByName.get(norm(folder));
    const id = code && `${code}-${String(Number(num)).padStart(3, '0')}`;
    return id && cardIds.has(id) ? id : null;
  };
  const linkIds = (html) => [...html.matchAll(/href="\/tcgpocket\/([a-z0-9'&;-]+)\/(\d+)\.shtml"/g)].map((m) => idOf(m[1], m[2]));
  const nameOf = new Map(cards.map((c) => [c.id, c.name?.en ?? c.name]));
  // « Either standard or Parallel count » : les autres impressions (même nom, même extension) comptent aussi.
  const withPrints = (id) => {
    const c = cards.find((x) => x.id === id);
    return (bySet.get(c.set) || []).filter((x) => norm(x.name?.en ?? x.name) === norm(nameOf.get(id))).map((x) => x.id);
  };

  const missions = []; const unknown = [];
  let set = null;
  // Découpage : en-têtes d'extension (<h2>) et lignes de mission (<td class="cen">nom</td> <td fooinfo>prérequis</td>
  // <td fooinfo>récompenses, dans un tableau imbriqué</td>).
  const tokens = [...html.matchAll(/<h2>([^<]+)<\/h2><\/td><\/tr>|<td class="cen">/g)];
  tokens.forEach((m, i) => {
    if (m[1]) { set = setByName.get(norm(m[1])) ?? null; if (!set) unknown.push(decode(m[1])); return; }
    if (!set) return;
    const chunk = html.slice(m.index + m[0].length, tokens[i + 1]?.index ?? html.length);
    const cells = chunk.split(/<td class="fooinfo"[^>]*>/);
    if (cells.length < 3) return;
    const name = text(cells[0]);
    const reqs = parseReqs(cells[1], { set, bySet, linkIds, withPrints, nameOf });
    if (!reqs.length) return;
    missions.push({ set, name, reqs, rewards: parseRewards(cells.slice(2).join(''), linkIds) });
  });
  return { missions, unknownSets: [...new Set(unknown)] };
}

function parseReqs(cell, { set, bySet, linkIds, withPrints, nameOf }) {
  const reqs = [];
  const lines = cell.split(/<br\s*\/?>/);
  let group = null; // { kind, n?, ids }
  let prints = false;
  // Groupe « Any of the Following N Cards » : chaque nom différent est requis, n'importe laquelle de ses versions compte.
  const flush = () => {
    if (group?.ids.length) {
      if (group.kind === 'one') {
        const byName = new Map();
        for (const id of group.ids) { const k = norm(nameOf.get(id)); if (!byName.has(k)) byName.set(k, []); byName.get(k).push(id); }
        for (const ids of byName.values()) reqs.push({ kind: 'one', ids });
      } else reqs.push(group);
    }
    group = null;
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line === '</td>') continue;
    const t = text(line);
    let m;
    if ((m = t.match(/^Any of the Following (\d+) Cards\s*:?$/i))) { flush(); group = { kind: 'one', ids: [] }; continue; }
    if ((m = t.match(/^Collect any (\d+) (?:for|of) the following$/i))) { flush(); group = { kind: 'count', n: Number(m[1]), ids: [] }; continue; }
    if (/^Either standard.*count for the following$/i.test(t)) { flush(); prints = true; continue; }
    const ids = linkIds(line).filter(Boolean);
    if (ids.length) {
      const q = t.match(/\*\s*(\d+)\s*$/);
      if (q) { flush(); reqs.push({ kind: 'qty', qty: Number(q[1]), ids }); continue; }
      const expanded = prints ? ids.flatMap(withPrints) : ids;
      if (group) group.ids.push(...expanded);
      else reqs.push({ kind: 'one', ids: [...new Set(expanded)] });
      continue;
    }
    if ((m = t.match(/^Any (.+)$/i))) {
      flush();
      const label = decode(m[1]).replace(/\s+cards?$/i, '').trim();
      const wanted = label.split(/\s+or\s+/i); // « Any Gastly or Haunter card »
      const hits = (bySet.get(set) || []).filter((c) => wanted.some((w) => speciesMatch(c.name?.en ?? c.name, w))).map((c) => c.id);
      if (hits.length && !/^\d/.test(label)) reqs.push({ kind: 'one', label, ids: hits });
      else reqs.push({ kind: 'text', text: t });
      continue;
    }
    if (t === 'Any' || !t) continue; // « Any » seul, suivi de cartes à prendre une à une
    flush();
    reqs.push({ kind: 'text', text: t });
  }
  flush();
  for (const r of reqs) if (r.ids) r.ids = [...new Set(r.ids)];
  return reqs;
}

function parseRewards(cell, linkIds) {
  const out = [];
  for (const id of linkIds(cell)) if (id) out.push({ card: id });
  for (const m of cell.matchAll(/<td>([^<]*?)<\/td>/g)) {
    const t = decode(m[1]).trim();
    if (!t) continue;
    const q = t.match(/^(.*?)\s*\*\s*(\d+)$/);
    const q2 = t.match(/^(.*?)\s*\*\s*$/); // « Sweet Honey card * » (quantité absente)
    out.push(q ? { item: q[1], qty: Number(q[2]) } : q2 ? { item: q2[1], qty: 1 } : { text: t });
  }
  return out;
}
