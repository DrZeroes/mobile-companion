import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bindDetailBackdrop } from './detail-panel.mjs';

// DOM minimal : juste ce que bindDetailBackdrop utilise.
function fakeDom() {
  const observers = [];
  const el = () => {
    const listeners = {};
    return { hidden: false, addEventListener: (t, f) => { listeners[t] = f; }, fire: (t) => listeners[t]?.(), before(n) { this.prev = n; } };
  };
  const doc = {
    createElement: el,
    defaultView: { MutationObserver: class { constructor(cb) { this.cb = cb; observers.push(this); } observe() {} } },
  };
  return { doc, el, notify: () => observers.forEach((o) => o.cb()) };
}

test('bindDetailBackdrop : fond inséré avant la fiche, caché si la fiche l’est', () => {
  const { doc, el } = fakeDom();
  const detail = el(); detail.hidden = true;
  const bd = bindDetailBackdrop(detail, () => {}, doc);
  assert.equal(detail.prev, bd);
  assert.equal(bd.className, 'detail-backdrop');
  assert.equal(bd.hidden, true);
});
test('bindDetailBackdrop : suit l’attribut hidden et ferme au clic', () => {
  const { doc, el, notify } = fakeDom();
  const detail = el(); detail.hidden = true;
  let closed = 0;
  const bd = bindDetailBackdrop(detail, () => { closed++; }, doc);
  detail.hidden = false; notify();
  assert.equal(bd.hidden, false);
  bd.fire('click');
  assert.equal(closed, 1);
});
