// pogo/scripts/lib/normalize.mjs - pokedex.json de pokemon-go-api → entrées du Pokédex (espèces, formes, costumes). Pur.
//
// Entrée : { key, dex, gen, form, formKind, name: { en, fr }, types, image, shinyImage, mega, gmax }
//   key : '6' (espèce), '19-ALOLA' (forme), '25-HOLIDAY_2016' / '201-A-HOLIDAY' (costume).
//   formKind : 'base' | 'regional' | 'other' | 'costume'.
// Une espèce sans image propre mais avec des formes (Zarbi) n'a pas d'entrée : seules ses formes existent en jeu.
// Costumes : assetForms avec un champ `costume`, ou une forme d'événement qui n'a qu'une image (Pikachu WCS, volant…).
// Les variantes femelles d'une même image ne sont pas des entrées à part.

const REGIONAL = /^(ALOLA|GALARIAN|HISUIAN|PALDEA)/;
const NOT_COSTUME = /^(MEGA|MEGA_X|MEGA_Y|GIGANTAMAX|PRIMAL|NORMAL)$/; // gérés par les cases Méga / Gigamax
const typeKey = (t) => (t?.type ? t.type.replace(/^POKEMON_TYPE_/, '').toLowerCase() : null);
const typesOf = (p) => [typeKey(p.primaryType), typeKey(p.secondaryType)].filter(Boolean);
const pretty = (suffix) => (suffix.length === 1 ? suffix : suffix.charAt(0) + suffix.slice(1).toLowerCase().replace(/_/g, ' '));
const KIND_RANK = { base: 0, regional: 1, other: 1, costume: 2 };

// Libellé lisible d'un costume : HALLOWEEN_2017_NOEVOLVE → « Halloween 2017 » ; FALL_2019 → « Automne 2019 ».
const WORDS = {
  GOFEST: ['GO Fest', 'GO Fest'], GOTOUR: ['GO Tour', 'GO Tour'], WCS: ['WCS', 'Championnats du monde'],
  HOLIDAY: ['Holiday', 'Fêtes'], HALLOWEEN: ['Halloween', 'Halloween'], FALL: ['Fall', 'Automne'],
  SPRING: ['Spring', 'Printemps'], SUMMER: ['Summer', 'Été'], WINTER: ['Winter', 'Hiver'],
  ANNIVERSARY: ['Anniversary', 'Anniversaire'], ANNIV: ['anniversary', 'anniversaire'], '5TH': ['5th', '5ᵉ'], TCG: ['TCG', 'JCC'],
  JAN: ['January', 'Janvier'], FEB: ['February', 'Février'], APRIL: ['April', 'Avril'], MAY: ['May', 'Mai'],
  NOVEMBER: ['November', 'Novembre'], FASHION: ['Fashion', 'Mode'], COPY: ['Clone', 'Clone'], FLYING: ['Flying', 'Volant'],
  HAT: ['hat', 'chapeau'], ADVENTURE: ['Adventure', 'Aventure'], BANDANA: ['bandana', 'bandana'], SAFARI: ['Safari', 'Safari'],
  COSTUME: ['Costume', 'Costume'], DOCTOR: ['Doctor', 'Docteur'], POP: ['Pop', 'Pop'], ROCK: ['Rock', 'Rock'], STAR: ['star', 'star'],
  TSHIRT: ['T-shirt', 'T-shirt'], GOGGLES: ['goggles', 'lunettes'], MONOCLE: ['monocle', 'monocle'],
  BLUE: ['blue', 'bleu'], RED: ['red', 'rouge'], YELLOW: ['yellow', 'jaune'], ROYAL: ['Royal', 'Royal'], NIGHTCAP: ['Nightcap', 'Bonnet de nuit'],
  GEMS: ['Gems', 'Gemmes'], HORIZONS: ['Horizons', 'Horizons'], INDONESIA: ['Indonesia', 'Indonésie'],
  KANTO: ['Kanto', 'Kanto'], JOHTO: ['Johto', 'Johto'], HOENN: ['Hoenn', 'Hoenn'], SINNOH: ['Sinnoh', 'Sinnoh'],
  VALOR: ['Valor', 'Bravoure'], MYSTIC: ['Mystic', 'Sagesse'], INSTINCT: ['Instinct', 'Intuition'],
};
const WHOLE = { ONE_YEAR_ANNIVERSARY: { en: '1st Anniversary', fr: '1er anniversaire' } };
export function costumeLabel(id) {
  if (WHOLE[id]) return WHOLE[id];
  const parts = String(id).replace(/_NOEVOLVE$/i, '').split('_').filter(Boolean);
  const word = (w, i) => {
    const hit = WORDS[w.toUpperCase()];
    if (hit) return [hit[0], hit[1]];
    const p = /^\d+$/.test(w) || w.length <= 2 ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    return [p, p];
  };
  const pairs = parts.map(word);
  return { en: pairs.map((p) => p[0]).join(' '), fr: pairs.map((p) => p[1]).join(' ') };
}

export function normalizePokedex(raw) {
  const out = [];
  const seen = new Set();
  const push = (e) => { if (!seen.has(e.key)) { seen.add(e.key); out.push(e); } };
  const costumeNames = new Set(); // même costume listé deux fois (champ costume + forme) : une seule entrée
  for (const p of raw) {
    const forms = Object.values(p.regionForms || {});
    const base = { en: p.names?.English ?? p.id, fr: p.names?.French ?? p.names?.English ?? p.id };
    const assetForms = (p.assetForms || []).filter((a) => !a.isFemale);
    const suffixOf = (formId) => (formId.startsWith(`${p.id}_`) ? formId.slice(p.id.length + 1) : formId);
    const formEntries = new Map(); // suffixe → entrée de forme (pour les costumes portés par une forme)
    const baseEntry = {
      key: String(p.dexNr), dex: p.dexNr, gen: p.generation, form: null, formKind: 'base', name: base, types: typesOf(p),
      image: p.assets?.image ?? null, shinyImage: p.assets?.shinyImage ?? null,
      mega: !!p.hasMegaEvolution, gmax: !!p.hasGigantamaxEvolution,
    };
    if (p.assets || !forms.length) push(baseEntry);
    for (const f of forms) {
      const suffix = suffixOf(f.formId);
      const assets = f.assets || assetForms.find((a) => (a.form === f.formId || a.form === suffix) && !a.costume) || null;
      const own = { en: f.names?.English, fr: f.names?.French };
      const name = {
        en: own.en && own.en !== base.en ? own.en : `${base.en} (${pretty(suffix)})`,
        fr: own.fr && own.fr !== base.fr ? own.fr : `${base.fr} (${pretty(suffix)})`,
      };
      const entry = {
        key: `${p.dexNr}-${suffix}`, dex: p.dexNr, gen: f.generation ?? p.generation, form: suffix,
        formKind: REGIONAL.test(suffix) ? 'regional' : 'other', name, types: typesOf(f.primaryType ? f : p),
        image: assets?.image ?? null, shinyImage: assets?.shinyImage ?? null,
        mega: !!f.hasMegaEvolution, gmax: !!f.hasGigantamaxEvolution,
      };
      formEntries.set(suffix, entry);
      push(entry);
    }
    const costume = (key, parent, id, a) => {
      const label = costumeLabel(id);
      const dedupe = `${parent.key}|${label.en}`;
      if (costumeNames.has(dedupe)) return;
      costumeNames.add(dedupe);
      push({
        key, dex: p.dexNr, gen: parent.gen, form: key.slice(String(p.dexNr).length + 1), formKind: 'costume',
        name: { en: `${parent.name.en} (${label.en})`, fr: `${parent.name.fr} (${label.fr})` },
        types: parent.types, image: a.image ?? null, shinyImage: a.shinyImage ?? null, mega: false, gmax: false,
      });
    };
    for (const a of assetForms) {
      const formSuffix = a.form ? suffixOf(a.form) : null;
      if (a.costume) {
        const parent = (formSuffix && formEntries.get(formSuffix)) || baseEntry;
        costume(`${p.dexNr}-${parent.form ? `${parent.form}-` : ''}${a.costume}`, parent, a.costume, a);
      } else if (formSuffix && !formEntries.has(formSuffix) && !NOT_COSTUME.test(formSuffix) && formSuffix !== suffixOf(p.formId || '')) {
        costume(`${p.dexNr}-${formSuffix}`, baseEntry, formSuffix, a); // forme d'événement sans fiche propre
      }
    }
  }
  return out.sort((a, b) => a.dex - b.dex || KIND_RANK[a.formKind] - KIND_RANK[b.formKind]
    || (a.form === null ? -1 : b.form === null ? 1 : a.form.localeCompare(b.form)));
}
