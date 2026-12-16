// ptcgp/js/missions.mjs - progression des missions de collection d'après la collection (cards : { id: nombre }). Pur.

// true / false, ou null si la condition n'est pas vérifiable automatiquement (kind 'text').
export function reqDone(req, cards) {
  const n = (id) => cards[id] || 0;
  if (req.kind === 'one') return req.ids.some((id) => n(id) > 0);
  if (req.kind === 'count') return req.ids.filter((id) => n(id) > 0).length >= req.n;
  if (req.kind === 'qty') return req.ids.some((id) => n(id) >= req.qty);
  return null;
}

export const missionKey = (m) => `${m.set}|${m.name}`;

// { done, total, unknown, status, manual } ; status : 'done' | 'check' (reste à vérifier à la main) | 'started' | 'todo'.
// manualDone : { [missionKey]: true } — une mission cochée à la main est terminée quoi que dise la collection.
export function missionProgress(mission, cards, manualDone = {}) {
  let done = 0; let total = 0; let unknown = 0;
  for (const r of mission.reqs) {
    const ok = reqDone(r, cards);
    if (ok === null) { unknown += 1; continue; }
    total += 1;
    if (ok) done += 1;
  }
  const manual = !!manualDone[missionKey(mission)];
  const status = manual || (done === total && !unknown) ? 'done' : done === total ? 'check' : done > 0 ? 'started' : 'todo';
  return { done, total, unknown, status, manual };
}

export const MISSION_STATUSES = ['all', 'todo', 'started', 'done'];
// Filtre de statut : « à faire » = pas commencée ou en cours ; « terminées » inclut « à vérifier ».
export function statusMatches(filter, status) {
  if (filter === 'todo') return status === 'todo' || status === 'started';
  if (filter === 'started') return status === 'started';
  if (filter === 'done') return status === 'done' || status === 'check';
  return true;
}

// Plusieurs statuts à la fois : [] = toutes. « Toutes » vide la sélection ; tout sélectionner revient à « Toutes ».
export function toggleStatus(selected, status) {
  if (status === 'all') return [];
  const next = selected.includes(status) ? selected.filter((s) => s !== status) : [...selected, status];
  return next.length === MISSION_STATUSES.length - 1 ? [] : next;
}
export const anyStatusMatches = (selected, status) => !selected.length || selected.some((s) => statusMatches(s, status));
