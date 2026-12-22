// fgo/scripts/lib/farming.mjs - meilleurs endroits où farmer chaque matériau.
// Taux de drop : tableur communautaire (Domus Aurea) repris par Chaldea (dropData.json).
// Noms des quêtes : Atlas Academy (NA si la quête y existe, sinon JP traduit en anglais).
import { fetchExport } from './atlas.mjs';

export const DROP_URL = 'https://raw.githubusercontent.com/chaldea-center/chaldea-data/main/dist/dropData.json';
export const QUEST_URL = (region, id) => `https://api.atlasacademy.io/nice/${region}/quest/${id}${region === 'JP' ? '?lang=en' : ''}`;
export const FARM_LIMIT = 8; // quêtes gardées par matériau

// domus = dropData.domusAurea : itemIds[i], questIds[j], apCosts[j], runs[j], sparseMatrix[i][j] = taux en %.
// → { itemId: [[questId, taux %], …] } du meilleur PA par objet au moins bon.
export function bestQuests(domus, limit = FARM_LIMIT) {
  const out = {};
  const { itemIds = [], questIds = [], apCosts = [], sparseMatrix = {} } = domus || {};
  itemIds.forEach((itemId, i) => {
    const row = sparseMatrix[i] || sparseMatrix[String(i)] || {};
    const list = Object.entries(row)
      .map(([j, rate]) => ({ q: questIds[j], ap: apCosts[j], rate: Number(rate) }))
      .filter((x) => x.q && x.ap > 0 && x.rate > 0)
      .sort((a, b) => a.ap / a.rate - b.ap / b.rate)
      .slice(0, limit);
    if (list.length) out[itemId] = list.map((x) => [x.q, x.rate]);
  });
  return out;
}

// Quête Atlas → [nom, lieu, chapitre, PA, sortie NA (1/0)].
export function questInfo(q, na) {
  const clean = (s) => String(s || '').replace(/\s*\n\s*/g, ' ').trim();
  return [clean(q.name), clean(q.spotName), clean(q.warLongName), q.consume || 0, na ? 1 : 0];
}

// Infos des quêtes utilisées ; reprend celles déjà connues (prev) pour éviter des centaines d'appels.
export async function fetchQuests(ids, prev = {}, opts = {}) {
  const out = {};
  for (const id of ids) {
    if (prev[id] && prev[id][4]) { out[id] = prev[id]; continue; } // déjà en NA : ne change plus
    const get = (region) => fetchExport(QUEST_URL(region, id), { ...opts, expect: 'object', maxRetries: 3 });
    try { out[id] = questInfo(await get('NA'), true); continue; } catch { /* pas (encore) en NA */ }
    try { out[id] = questInfo(await get('JP'), false); } catch { if (prev[id]) out[id] = prev[id]; }
  }
  return out;
}

export function buildFarming(domus, quests) {
  const items = bestQuests(domus);
  const used = new Set(Object.values(items).flat().map(([q]) => String(q)));
  for (const [itemId, list] of Object.entries(items)) {
    items[itemId] = list.filter(([q]) => quests[q]);
    if (!items[itemId].length) delete items[itemId];
  }
  return { quests: Object.fromEntries([...used].filter((q) => quests[q]).map((q) => [q, quests[q]])), items };
}
