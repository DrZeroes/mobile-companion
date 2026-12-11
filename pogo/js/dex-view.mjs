// pogo/js/dex-view.mjs - filtres, tri et compteurs du Pokédex. Pur, sans DOM.
import { FLAGS } from './collection.mjs';

export const GENS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
export const TYPES = ['normal', 'fire', 'water', 'grass', 'electric', 'ice', 'fighting', 'poison', 'ground',
  'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'];
export const FORM_KINDS = ['base', 'regional', 'other', 'costume'];
export const SORTS = ['dex', 'name'];

// Méga et Gigamax n'existent que pour certaines espèces.
export const applicableFlags = (e) => FLAGS.filter((f) => (f === 'mega' ? e.mega : f === 'gmax' ? e.gmax : true));

const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function filterEntries(entries, dex, {
  query = '', status = 'all', gens = [], types = [], formKinds = [], missing = [],
} = {}) {
  const q = fold(query).trim();
  const num = q.replace(/^#/, '');
  return entries.filter((e) => {
    const f = dex[e.key] || {};
    if (status === 'caught' && !f.caught) return false;
    if (status === 'missing' && f.caught) return false;
    if (gens.length && !gens.includes(e.gen)) return false;
    if (types.length && !e.types.some((t) => types.includes(t))) return false;
    if (formKinds.length && !formKinds.includes(e.formKind)) return false;
    if (missing.length) {
      const ok = applicableFlags(e);
      if (!missing.every((m) => ok.includes(m) && !f[m])) return false;
    }
    if (!q) return true;
    if (/^\d+$/.test(num)) return String(e.dex) === num;
    return fold(e.name.fr).includes(q) || fold(e.name.en).includes(q);
  });
}

// sort : 'dex-asc' | 'dex-desc' | 'name-asc' | 'name-desc'.
export function sortEntries(list, sort = 'dex-asc', lang = 'fr') {
  const [key, dir] = String(sort).split('-');
  const sign = dir === 'desc' ? -1 : 1;
  const byDex = (a, b) => a.dex - b.dex || (a.form ?? '').localeCompare(b.form ?? '');
  const cmp = key === 'name' ? (a, b) => a.name[lang].localeCompare(b.name[lang], lang) || byDex(a, b) : byDex;
  return [...list].sort((a, b) => sign * cmp(a, b));
}

export function progress(entries, dex, flag) {
  let owned = 0; let total = 0;
  for (const e of entries) {
    if (!applicableFlags(e).includes(flag)) continue;
    total += 1;
    if (dex[e.key]?.[flag]) owned += 1;
  }
  return { owned, total };
}
