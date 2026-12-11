// pogo/scripts/lib/normalize.mjs - pokedex.json de pokemon-go-api → entrées du Pokédex (espèces + formes). Pur.
//
// Entrée : { key, dex, gen, form, formKind, name: { en, fr }, types, image, shinyImage, mega, gmax }
//   key : '6' (espèce) ou '19-ALOLA' (forme) ; formKind : 'base' | 'regional' | 'other'.
// Une espèce sans image propre mais avec des formes (Zarbi) n'a pas d'entrée : seules ses formes existent en jeu.

const REGIONAL = /^(ALOLA|GALARIAN|HISUIAN|PALDEA)/;
const typeKey = (t) => (t?.type ? t.type.replace(/^POKEMON_TYPE_/, '').toLowerCase() : null);
const typesOf = (p) => [typeKey(p.primaryType), typeKey(p.secondaryType)].filter(Boolean);
const pretty = (suffix) => (suffix.length === 1 ? suffix : suffix.charAt(0) + suffix.slice(1).toLowerCase().replace(/_/g, ' '));

export function normalizePokedex(raw) {
  const out = [];
  for (const p of raw) {
    const forms = Object.values(p.regionForms || {});
    const base = { en: p.names?.English ?? p.id, fr: p.names?.French ?? p.names?.English ?? p.id };
    if (p.assets || !forms.length) {
      out.push({
        key: String(p.dexNr), dex: p.dexNr, gen: p.generation, form: null, formKind: 'base', name: base, types: typesOf(p),
        image: p.assets?.image ?? null, shinyImage: p.assets?.shinyImage ?? null,
        mega: !!p.hasMegaEvolution, gmax: !!p.hasGigantamaxEvolution,
      });
    }
    for (const f of forms) {
      const suffix = f.formId.startsWith(`${p.id}_`) ? f.formId.slice(p.id.length + 1) : f.formId;
      const assets = f.assets || (p.assetForms || []).find((a) => a.form === f.formId && !a.costume) || null;
      const own = { en: f.names?.English, fr: f.names?.French };
      const name = {
        en: own.en && own.en !== base.en ? own.en : `${base.en} (${pretty(suffix)})`,
        fr: own.fr && own.fr !== base.fr ? own.fr : `${base.fr} (${pretty(suffix)})`,
      };
      out.push({
        key: `${p.dexNr}-${suffix}`, dex: p.dexNr, gen: f.generation ?? p.generation, form: suffix,
        formKind: REGIONAL.test(suffix) ? 'regional' : 'other', name, types: typesOf(f.primaryType ? f : p),
        image: assets?.image ?? null, shinyImage: assets?.shinyImage ?? null,
        mega: !!f.hasMegaEvolution, gmax: !!f.hasGigantamaxEvolution,
      });
    }
  }
  return out.sort((a, b) => a.dex - b.dex || (a.form === null ? -1 : b.form === null ? 1 : a.form.localeCompare(b.form)));
}
