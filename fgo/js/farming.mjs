// fgo/js/farming.mjs - où farmer un matériau (data/farming.json). Pur, sans DOM.
// farm = { quests: { id: [nom, lieu, chapitre, PA, NA 1/0] }, items: { itemId: [[questId, taux %], …] } }

// Quêtes d'un matériau, de la moins chère en PA par objet à la plus chère.
export function farmSpots(farm, itemId, limit = 6) {
  const list = farm?.items?.[String(itemId)] || [];
  return list.map(([q, rate]) => {
    const x = farm.quests?.[q];
    if (!x || !(rate > 0)) return null;
    const [name, spot, war, ap, na] = x;
    return { id: String(q), name, spot, war, ap, rate, apPerDrop: ap / (rate / 100), na: !!na, daily: /Daily/i.test(spot) || /Daily/i.test(war) };
  }).filter(Boolean).sort((a, b) => a.apPerDrop - b.apPerDrop).slice(0, limit);
}

// PA estimés pour obtenir n objets à cet endroit.
export const apFor = (n, spot) => Math.ceil(Math.max(0, n) * spot.apPerDrop);
