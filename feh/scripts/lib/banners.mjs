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

// Taux d'une bannière, lus dans le modèle {{#invoke:SummoningFocus|focusPage …}} de sa page.
// Une page peut en contenir plusieurs (rediffusions) : on prend celui qui commence à `startIso`, sinon le dernier.
const RATE_KEYS = { rarity5FocusPercent: 'focus5', rarity5Percent: 'r5', rarity4SpecialPercent: 'sp4', rarity4SHSpecialPercent: 'shsp4', rarity4Percent: 'r4', rarity3Percent: 'r3' };
export function parseRates(wikitext, startIso) {
  const blocks = String(wikitext || '').split('{{#invoke:SummoningFocus').slice(1).map((blk) => {
    const rates = {};
    for (const m of blk.matchAll(/\|(rarity\w+Percent)\s*=\s*([\d.]+)\s*%/g)) if (RATE_KEYS[m[1]]) rates[RATE_KEYS[m[1]]] = Number(m[2]);
    const start = (/\|start\s*=\s*([\dT:-]+Z)/.exec(blk) || [])[1] || null;
    return { start, rates };
  }).filter((x) => Object.keys(x.rates).length);
  if (!blocks.length) return null;
  return (blocks.find((x) => x.start === startIso) || blocks.at(-1)).rates;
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
  // Listes actuelles : 4★ spéciales (SHSpecialRate, specialRate), 5★ hors vedette (r5), 4★ (r4 : héros 3-4★ et 4★), 3★ (r3).
  const pools = { SHSpecialRate: [], specialRate: [], r5: [], r4: [], r3: [] };
  const add = (k, id) => { if (!pools[k].includes(id)) pools[k].push(id); };
  for (const r of poolRows || []) {
    const id = idOfPage(String(r.Page || '').trim());
    if (!id) continue;
    const rar = String(r.Rarity);
    const prop = String(r.Property || '');
    if (rar === '5' && (prop === 'SHSpecialRate' || prop === 'specialRate')) add(prop, id);
    else if (rar === '5' && !prop) add('r5', id);
    else if (rar === '4' && !prop) add('r4', id);
    else if (rar === '3' && !prop) { add('r3', id); add('r4', id); }
  }
  return { banners, pools };
}
