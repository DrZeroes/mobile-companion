// feh/js/banners.mjs - bannières en cours / à venir et ce qu'il me manque dedans. Pur, sans DOM.
// data : data/banners.json ({ banners: [{ name, type, start, end, focus: [id], pool }], pools: { clé: [id] } }).

// En cours : commencée et pas finie (la plus proche de la fin d'abord) ; à venir : par date de début.
export function bannerGroups(data, nowIso) {
  const list = data?.banners || [];
  const current = list.filter((b) => b.start <= nowIso && b.end > nowIso).sort((a, b) => a.end.localeCompare(b.end) || a.name.localeCompare(b.name));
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

// Jours entiers restants avant une date (0 = aujourd'hui).
export const daysUntil = (iso, nowIso) => Math.max(0, Math.ceil((Date.parse(iso) - Date.parse(nowIso)) / 86400000));
