// shared/data-date.mjs - « Données du 15 déc. 2026 à 11:05 » en haut de chaque jeu (heure locale de l'appareil).

export function dataDateText(iso, lang, t, timeZone) {
  const d = new Date(iso ?? NaN);
  if (Number.isNaN(d.getTime())) return '';
  const loc = lang === 'fr' ? 'fr-FR' : 'en-GB';
  return t('data.updated', {
    date: d.toLocaleDateString(loc, { day: 'numeric', month: 'short', year: 'numeric', timeZone }),
    time: d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', timeZone }),
  });
}

export function showDataDate(iso, lang, t) {
  const el = document.getElementById('data-date');
  if (!el) return;
  el.textContent = dataDateText(iso, lang, t);
  el.title = el.textContent ? t('data.updatedHelp') : '';
}
