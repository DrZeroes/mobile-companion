// feh/js/banners.mjs - bannières en cours / à venir et ce qu'il me manque dedans. Pur, sans DOM.
// data : data/banners.json ({ banners: [{ name, type, start, end, focus: [id], pool }], pools: { clé: [id] } }).

// En cours : commencée et pas finie (la plus récente d'abord) ; à venir : par date de début.
export function bannerGroups(data, nowIso) {
  const list = data?.banners || [];
  const current = list.filter((b) => b.start <= nowIso && b.end > nowIso).sort((a, b) => b.start.localeCompare(a.start) || a.name.localeCompare(b.name));
  const upcoming = list.filter((b) => b.start > nowIso).sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name));
  return { current, upcoming };
}

// Héros de la bannière (vedettes, ou liste de l'invocation gratuite) et ceux que je possède.
export function bannerHeroes(b, pools, ownedIds) {
  const ids = b.focus?.length ? b.focus : (b.pool && pools?.[b.pool]) || [];
  const owned = ids.filter((id) => ownedIds.has(id));
  const missing = ids.filter((id) => !ownedIds.has(id));
  return { ids, owned, missing, isPool: !b.focus?.length && !!b.pool };
}

// Onglet du jeu (Nouveautés / Recommandés / Retours) d'après le type wiki ; une bannière ajoutée à la main peut le donner (tab).
export const GAME_TABS = ['new', 'recommended', 'revival'];
const NEW_TYPES = new Set(['New Heroes', 'Special', 'Emblem', 'Celebratory', 'Legendary', 'Mythic', 'Legendary Heroes', 'Mythic Heroes']); // Double Special Heroes : « Recommandés » dans le jeu (vu le 2026-12-23)
// Types rediffusés sous le même nom de type : « Retours » si aucun héros en vedette n'est récent.
const RERUN_TYPES = new Set(['New Heroes', 'Special', 'Emblem']);
const RERUN_DAYS = 30; // héros le plus récent sorti plus de 30 jours avant le début de la bannière
function isRerun(b, heroById) {
  if (!RERUN_TYPES.has(b.type) || !b.focus?.length || !b.start || !heroById) return false;
  const start = Date.parse(b.start);
  // Héros absent du catalogue ou sans date : sans doute tout nouveau.
  return b.focus.every((id) => start - Date.parse(heroById.get(id)?.releaseDate || b.start) > RERUN_DAYS * 86400000);
}
export function gameTab(b, heroById = null) {
  if (GAME_TABS.includes(b.tab)) return b.tab;
  // Retours : les rediffusions, et les bannières que le jeu range aussi dans « Retours »
  // (tour de l'éveil, tourmente, nouveau pouvoir, héros avec une compétence donnée : Aria…).
  if (/Revival|Hall of Forms|Tempest Trials|New Power|^Skill$/i.test(b.type || '')) return 'revival';
  if (/Arena Reward/i.test(b.name || '')) return 'revival'; // récompense d'arène : « Retours » dans le jeu
  if (isRerun(b, heroById)) return 'revival';
  return NEW_TYPES.has(b.type) ? 'new' : 'recommended';
}

// Clé d'une bannière (masquage) : ses héros en vedette s'il y en a — la même bannière ajoutée à la main puis
// publiée par le wiki garde ainsi sa clé —, sinon sa page.
export const bannerKey = (b) => (b.focus?.length ? `focus:${[...b.focus].sort().join('|')}` : `page:${b.page || b.name}`);

// Bannières ajoutées à la main (data/banners.manual.json) : en attendant le wiki. Chacune disparaît
// dès qu'une bannière du wiki correspond à son motif `hideIf` (nom de bannière, sans casse).
export function mergeManual(data, manual) {
  const wiki = data?.banners || [];
  const extra = (manual?.banners || []).filter((m) => {
    if (!m?.name || !m.start || !m.end) return false;
    let re = null;
    try { re = m.hideIf ? new RegExp(m.hideIf, 'i') : null; } catch { re = null; }
    // Remplacée dès que le wiki publie une bannière au nom correspondant ou avec les mêmes héros.
    const key = bannerKey({ focus: m.focus || [], name: m.name });
    return !wiki.some((b) => (re && (re.test(b.name) || re.test(b.page || ''))) || (m.focus?.length && bannerKey(b) === key));
  }).map((m) => ({ focus: [], pool: null, type: 'Free Summon', ...m, manual: true }));
  return { ...(data || {}), banners: [...wiki, ...extra], pools: data?.pools || {} };
}

// Jours entiers restants avant une date (0 = aujourd'hui).
export const daysUntil = (iso, nowIso) => Math.max(0, Math.ceil((Date.parse(iso) - Date.parse(nowIso)) / 86400000));

// Tri comme dans le jeu : couleur (rouge, bleu, vert, incolore), puis arme, puis nom. Héros inconnus à la fin.
// Codes du catalogue : r rouge, b bleu, v vert, g gris (incolore).
const COLOR_ORDER = ['r', 'b', 'v', 'g'];
const WEAPON_ORDER = ['sword', 'lance', 'axe', 'tome', 'bow', 'dagger', 'staff', 'breath', 'beast'];
const rank = (list, x) => { const i = list.indexOf(x); return i < 0 ? list.length : i; };
export function sortByColor(ids, heroById) {
  return [...ids].sort((a, b) => {
    const x = heroById.get(a);
    const y = heroById.get(b);
    if (!x || !y) return (x ? 0 : 1) - (y ? 0 : 1) || String(a).localeCompare(String(b));
    return rank(COLOR_ORDER, x.color) - rank(COLOR_ORDER, y.color)
      || rank(WEAPON_ORDER, x.weapon) - rank(WEAPON_ORDER, y.weapon)
      || String(x.name).localeCompare(String(y.name));
  });
}

// Noms de bannières en français : le wiki n'a que l'anglais. On ne traduit que les noms vérifiés
// dans le jeu ; le reste garde son nom anglais.
const NAME_FR = { 'Hall of Forms': "tour de l'éveil", 'Tempest Trials': 'tourmente', 'New Power': 'nouveau pouvoir', 'Double Special Heroes': 'héros spéciaux x2' };
export function bannerTitle(b, lang) {
  if (lang !== 'fr' || b.manual) return b.name;
  const arena = /^Free Summon:\s*Arena Reward\s*(\d+)$/.exec(b.name || '');
  if (arena) return `Invocation gratuite : récompense d'arène ${arena[1]}`;
  const weekly = /^Focus:\s*Weekly Revival\s*(\d+)$/.exec(b.name || '');
  if (weekly) return `Focus : retour hebdomadaire ${weekly[1]}`;
  const m = /^Focus:\s*(.+?)(\s+Revival)?$/.exec(b.name || '');
  if (!m || !NAME_FR[m[1]]) return b.name;
  return `Focus : ${NAME_FR[m[1]]}${m[2] ? ' (retour)' : ''}`;
}
