// ptcgp/scripts/lib/secrets.mjs - missions secrètes : Serebii ne les signale pas, Bulbapedia les range à part
// (« Secret Missions » dans « Themed Collections » de chaque extension). Pur, sauf fetchSecrets.
import { BULBAPEDIA, getPage } from './spare.mjs';
import { decode } from './missions.mjs';

// « &star; », « PokÃ© » et « \u00e9 » : restes d'encodage de Serebii.
const fix = (s) => decode(String(s ?? '')).replace(/Ã©/g, 'é').replace(/\\u00e9/g, 'é');
const norm = (s) => fix(s).replace(/&\w+;/g, '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');

// Secrètes dont le nom sur Serebii est trop déformé pour être reconnu (vérifiées à la main).
const MANUAL = new Set([
  "A3|Wiwshiwashi and 1's School", 'A3b|A Sweets Party of Epic Proportions Collect 100 of the eligible cards',
  'A4b|Collect Special IR & SIR Cards', 'B4b|Collect 1 special 2 Star card',
]);

// Page Bulbapedia → { regular: [noms], secret: [noms] } ; null tant que le tableau n'existe pas.
export function parseSecrets(wikitext) {
  const out = { regular: [], secret: [] };
  let on = false; let secret = false;
  for (const line of String(wikitext ?? '').split('\n')) {
    if (line.startsWith('{{TCGPocketCollection/Header')) { on = true; secret = false; continue; }
    if (!on) continue;
    if (line.startsWith('|}')) break; // le tableau suivant est l'ancienne version des mêmes missions
    if (/^!\s*colspan/.test(line)) { secret = /Secret Mission/i.test(line); continue; }
    const name = line.match(/^\{\{TCGPocketCollection\/Entry\|collection=(.*)/)?.[1];
    if (name) out[secret ? 'secret' : 'regular'].push(name.replace(/<br.*$/i, '').replace(/\{\{[^}]*\}\}/g, '').replace(/''+/g, '').trim());
  }
  return out.regular.length + out.secret.length ? out : null;
}

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

// Noms d'une même extension → Map(nom chez nous → secrète ?). D'abord les noms identiques, puis les plus proches
// parmi ceux qui restent (fautes de frappe) ; sans équivalent : absent de la Map.
export function matchSecrets(names, { regular, secret }) {
  const out = new Map();
  let wiki = [...regular.map((n) => ({ key: norm(n), secret: false })), ...secret.map((n) => ({ key: norm(n), secret: true }))];
  const left = [];
  for (const name of names) {
    const hit = wiki.find((w) => w.key === norm(name));
    if (hit) out.set(name, hit.secret); else left.push(name);
  }
  const used = new Set(names.filter((n) => out.has(n)).map(norm));
  wiki = wiki.filter((w) => !used.has(w.key));
  for (const name of left) {
    const key = norm(name);
    const near = wiki.map((w) => ({ w, d: key.length > 10 && w.key.length > 10 && (key.startsWith(w.key) || w.key.startsWith(key)) ? 0 : distance(key, w.key) }))
      .filter(({ w, d }) => d <= Math.max(2, Math.floor(Math.min(key.length, w.key.length) * 0.2))).sort((a, b) => a.d - b.d);
    if (!near.length) continue;
    out.set(name, near[0].w.secret);
    wiki = wiki.filter((w) => w !== near[0].w);
  }
  // Toutes les secrètes du wiki sont attribuées : ce qui reste chez nous est normal.
  if (!wiki.some((w) => w.secret)) for (const name of names) if (!out.has(name)) out.set(name, false);
  return out;
}

// Complète les missions avec secret: true / false. Pages lues : extensions récentes et celles sans information ;
// les autres reprennent la valeur du dernier passage. En cas d'échec, on garde aussi la valeur précédente.
export async function addSecrets(missions, previous, sets, { fetchImpl = globalThis.fetch, warn = () => {}, recent = 2, ...opts } = {}) {
  const key = (m) => `${m.set}|${m.name}`;
  const known = new Map((previous || []).filter((m) => typeof m.secret === 'boolean').map((m) => [key(m), m.secret]));
  const codes = [...new Set(missions.map((m) => m.set))];
  const newest = sets.filter((s) => codes.includes(s.code)).sort((a, b) => String(b.releaseDate).localeCompare(String(a.releaseDate))).slice(0, recent).map((s) => s.code);
  for (const s of sets.filter((x) => codes.includes(x.code))) {
    const list = missions.filter((m) => m.set === s.code);
    if (!newest.includes(s.code) && list.some((m) => known.has(key(m)))) continue;
    try {
      const page = `${s.name.en.replace(/’/g, "'")} (TCG Pocket)`;
      const json = JSON.parse(new TextDecoder().decode(await getPage(`${BULBAPEDIA}?action=parse&prop=wikitext&format=json&redirects=1&page=${encodeURIComponent(page)}`, fetchImpl, opts)));
      const found = parseSecrets(json?.parse?.wikitext?.['*']);
      if (!found) continue;
      const hits = matchSecrets(list.map((m) => m.name), found);
      for (const m of list) if (hits.has(m.name)) known.set(key(m), hits.get(m.name));
    } catch (err) { warn(`[fetch-ptcgp] missions secrètes de ${s.code} indisponibles (${err.message})`); }
  }
  for (const k of MANUAL) known.set(k, true);
  return missions.map((m) => (known.has(key(m)) ? { ...m, secret: known.get(key(m)) } : m));
}
