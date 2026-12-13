// shared/detail-panel.mjs - fond derrière la fiche détail (#detail) : un clic à côté de la fiche la ferme.
// Le fond suit l'attribut hidden de la fiche ; les jeux continuent d'ouvrir / fermer la fiche comme avant.

export function bindDetailBackdrop(detail, close, doc = detail.ownerDocument) {
  const backdrop = doc.createElement('div');
  backdrop.className = 'detail-backdrop';
  backdrop.hidden = detail.hidden;
  backdrop.addEventListener('click', () => close());
  detail.before(backdrop);
  new doc.defaultView.MutationObserver(() => { backdrop.hidden = detail.hidden; })
    .observe(detail, { attributes: true, attributeFilter: ['hidden'] });
  return backdrop;
}
