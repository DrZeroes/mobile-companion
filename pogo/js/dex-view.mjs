// pogo/js/dex-view.mjs - filtres, tri et compteurs du Pokédex. Pur, sans DOM.
import { FLAGS } from './collection.mjs';

export const GENS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
export const TYPES = ['normal', 'fire', 'water', 'grass', 'electric', 'ice', 'fighting', 'poison', 'ground',
  'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'];
export const FORM_KINDS = ['base', 'regional', 'other', 'costume'];
export const SORTS = ['dex', 'name', 'release'];
export const RELEASES = ['released', 'unreleased'];
export const STATUSES = ['all', 'caught', 'missing', 'wanted', 'dupe'];

export const isReleased = (e) => !e.rel || e.rel.released !== null; // sans info du wiki : on suppose sorti

// Cases proposées pour une entrée. Méga / Gigamax : seulement les espèces concernées. Avec les sorties du wiki (e.rel) :
// pas sorti → aucune case ; chromatique, obscur (et purifié), Dynamax, Gigamax seulement si sortis ; chanceux seulement
// si échangeable. Une case déjà cochée reste toujours visible (wiki en retard, ou erreur).
export function applicableFlags(e, f = {}) {
  const r = e.rel;
  const ok = (flag) => {
    if (flag === 'mega' && !e.mega) return false;
    if (flag === 'gmax' && !e.gmax) return false;
    if (!r) return true;
    if (r.released === null) return false;
    if (flag === 'shiny') return !!r.shiny;
    if (flag === 'shadow' || flag === 'purified') return !!r.shadow;
    if (flag === 'dynamax') return !!r.dynamax;
    if (flag === 'gmax') return !!r.gmax;
    if (flag === 'lucky') return !r.untradable;
    return true;
  };
  return FLAGS.filter((flag) => f[flag] || ok(flag));
}

const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function filterEntries(entries, dex, {
  query = '', status = 'all', gens = [], types = [], formKinds = [], missing = [], releases = [], wanted = {},
} = {}) {
  const q = fold(query).trim();
  const num = q.replace(/^#/, '');
  return entries.filter((e) => {
    const f = dex[e.key] || {};
    if (status === 'caught' && !f.caught) return false;
    if (status === 'missing' && (f.caught || !isReleased(e))) return false;
    if (status === 'wanted' && !wanted[e.key]) return false;
    if (status === 'dupe' && !f.dupe) return false;
    if (releases.length && !releases.includes(isReleased(e) ? 'released' : 'unreleased')) return false;
    if (gens.length && !gens.includes(e.gen)) return false;
    if (types.length && !e.types.some((t) => types.includes(t))) return false;
    if (formKinds.length && !formKinds.includes(e.formKind)) return false;
    if (missing.length) {
      const ok = applicableFlags(e, f);
      if (!missing.every((m) => ok.includes(m) && !f[m])) return false;
    }
    if (!q) return true;
    if (/^\d+$/.test(num)) return String(e.dex) === num;
    return fold(e.name.fr).includes(q) || fold(e.name.en).includes(q);
  });
}

// sort : 'dex-asc' | 'dex-desc' | 'name-asc' | 'name-desc' | 'release-asc' | 'release-desc' (dates inconnues ou pas sorti à la fin).
export function sortEntries(list, sort = 'dex-asc', lang = 'fr') {
  const [key, dir] = String(sort).split('-');
  const sign = dir === 'desc' ? -1 : 1;
  const byDex = (a, b) => a.dex - b.dex || (a.form ?? '').localeCompare(b.form ?? '');
  if (key === 'release') {
    const d = (e) => (e.rel?.released && e.rel.released !== '?' ? e.rel.released : null);
    return [...list].sort((a, b) => {
      const x = d(a); const y = d(b);
      if (!x || !y) return (x ? -1 : y ? 1 : 0) || byDex(a, b);
      return sign * x.localeCompare(y) || byDex(a, b);
    });
  }
  const cmp = key === 'name' ? (a, b) => a.name[lang].localeCompare(b.name[lang], lang) || byDex(a, b) : byDex;
  return [...list].sort((a, b) => sign * cmp(a, b));
}

export function progress(entries, dex, flag) {
  let owned = 0; let total = 0;
  for (const e of entries) {
    if (!applicableFlags(e, dex[e.key]).includes(flag)) continue;
    total += 1;
    if (dex[e.key]?.[flag]) owned += 1;
  }
  return { owned, total };
}
