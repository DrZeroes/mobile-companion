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

// CE qui augmentent le drop d'un matériau : +5 %, +25 % à MLB (appliqué au taux d'origine).
export const CE_DROP_BONUS = { base: 5, mlb: 25 };
export const dropCes = (ces, itemName) => (itemName ? (ces || []).filter((c) => c.drop === itemName) : []);
// PA par objet avec un bonus de drop (en %), ex. 25 → taux × 1,25.
export const withBonus = (spot, bonus) => spot.apPerDrop / (1 + bonus / 100);
