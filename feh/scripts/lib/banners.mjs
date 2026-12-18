// feh/scripts/lib/banners.mjs - bannières d'invocation en cours et à venir (wiki FEH, Cargo). Pur.
// eventRows : SummoningEvents ⋈ SummoningEventFocuses (une ligne par héros en vedette, Unit vide sans vedette).
// poolRows : SummoningAvailability encore valables (Page, Rarity, Property).

const iso = (s) => (s ? `${String(s).replace(' ', 'T')}Z` : null);

// Invocation gratuite sans vedette : elle tire dans une liste 4★ spéciale.
// « SHSR » = héros spéciaux (SHSpecialRate) ; sinon la liste 4★ spéciale (specialRate).
export function poolOf(b) {
  if (b.focus.length || b.type !== 'Free Summon') return null;
  return /SHSR/i.test(b.name) ? 'SHSpecialRate' : 'specialRate';
}

export function buildBanners(eventRows, poolRows, { idOfPage = (p) => p, nowIso }) {
  const byPage = new Map();
  for (const r of eventRows || []) {
    const page = String(r.Page || '').trim();
    if (!page) continue;
    if (!byPage.has(page)) {
      byPage.set(page, { page, name: String(r.Name || page).trim(), type: String(r.EventType || '').trim(), start: iso(r.StartTime), end: iso(r.EndTime), focus: [] });
    }
    const unit = String(r.Unit || '').trim();
    const b = byPage.get(page);
    if (unit && !b.focus.includes(unit)) b.focus.push(unit);
  }
  const banners = [...byPage.values()]
    .filter((b) => b.end && b.end > nowIso)
    .map((b) => ({ ...b, pool: poolOf(b) }))
    .sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name));
  const pools = { SHSpecialRate: [], specialRate: [] };
  for (const r of poolRows || []) {
    if (String(r.Rarity) !== '5' || !(r.Property in pools)) continue;
    const id = idOfPage(String(r.Page || '').trim());
    if (id && !pools[r.Property].includes(id)) pools[r.Property].push(id);
  }
  return { banners, pools };
}
