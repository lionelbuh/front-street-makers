/*
 * Walk down Front Street: every business on one long street, today's rotation
 * nearest the arch, then everyone else, with an open Chalet every few stalls.
 * Also the chalet pages (chalet/<slug>/, the address people share): they start
 * in front of that Chalet, with it open.
 */
import { api, forStall } from './api.js';
import { $, $$, esc, root, bootChrome, setupProfileDialog, openProfile, openFreeStall } from './ui.js';

bootChrome();
const walkEl = $('#walk');

// Daytime / Evening, remembered for the visit like on the street
const sceneButtons = $$('.walk-scene button');
function setScene(s) {
  walkEl.dataset.scene = s;
  sceneButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.scene === s)));
  try { sessionStorage.setItem('th-scene', s); } catch (e) { /* optional */ }
}
try { const saved = sessionStorage.getItem('th-scene'); if (saved) setScene(saved); } catch (e) { /* optional */ }
sceneButtons.forEach((b) => b.addEventListener('click', () => setScene(b.dataset.scene)));

(async () => {
  let data;
  try { data = await api.market(); } catch (err) { data = { businesses: [], featured: [] }; }
  // the approved seasonal look (nothing seasonal shows without the admin's approval)
  if (window.TH.applySeason) window.TH.applySeason(data.season);
  const all = data.businesses.map(forStall);
  const byId = new Map(all.map((b) => [b.id, b]));
  const featured = data.featured.map((id) => byId.get(id)).filter(Boolean);
  const rest = all.filter((b) => !featured.includes(b)).sort((a, b) => a.name.localeCompare(b.name));
  const order = featured.concat(rest);
  // an open Chalet after every seven businesses, and always at least one
  const slots = [];
  order.forEach((b, i) => { slots.push(b); if ((i + 1) % 7 === 0) slots.push(null); });
  if (!slots.includes(null)) slots.push(null);

  setupProfileDialog({ urls: true });
  const card = $('#walk-card');
  const walk = window.TH.mountWalk({
    root: walkEl,
    slots,
    onOpen: (b) => openProfile(b, order),
    onOpenFree: openFreeStall,
    onStart: () => start(),
    onNear: (n) => {
      if (!n) { card.hidden = true; return; }
      const b = n.b;
      const arrow = '↑';
      const items = b && Array.isArray(b.showcase) ? b.showcase.slice(0, 3) : [];
      card.innerHTML = b
        ? `<span class="wc-side" aria-hidden="true">${arrow}</span>
           <span class="wc-text"><span class="wc-kicker">${esc(b.type ? String(b.type).split(' · ')[0] : '')} · ${esc(b.city)}</span><span class="wc-name">${esc(b.name)}</span>
           ${items.length ? `<span class="wc-items">${items.map((p) => `<span>${esc(p.name)}${p.price ? ` <b>${esc(p.price)}</b>` : ''}</span>`).join('')}</span>` : ''}</span>
           <button type="button" class="btn wc-visit">Visit Chalet <span aria-hidden="true">→</span></button>`
        : `<span class="wc-side" aria-hidden="true">${arrow}</span>
           <span class="wc-text"><span class="wc-kicker">Open Chalet</span><span class="wc-name">Your business here</span></span>
           <a class="btn wc-visit" href="${root()}get-listed/">Join for free <span aria-hidden="true">→</span></a>`;
      card.hidden = false;
    }
  });
  if (!walk) return;
  card.addEventListener('click', (e) => { if (e.target.closest('button.wc-visit')) walk.openNear(); });
  // leaving the inside: back out through the door, to the same spot on the street
  const profile = $('#profile'), closeBtn = $('#profile-close');
  if (closeBtn) closeBtn.innerHTML = '<span aria-hidden="true">←</span> Back to the street';
  if (profile) profile.addEventListener('close', () => walk.leave());

  // into the street: the button, or simply starting to walk
  const go = $('#walk-go');
  let started = false;
  function start() {
    if (started) return;
    started = true;
    $('#walk-arch').classList.add('leaving');
    setTimeout(() => { $('#walk-arch').hidden = true; }, 600);
    walk.enter();
  }
  go.addEventListener('click', start);
  // ?go=1 (the admin's season previews): straight into the street, no arch
  if (!$('#business') && /[?&]go=1\b/.test(location.search)) start();

  // a chalet page: no arch, stand in front of the Chalet and step inside
  const holder = $('#business');
  const slug = holder && holder.dataset.slug;
  if (!slug) { go.focus({ preventScroll: true }); return; }
  started = true;
  $('#walk-arch').hidden = true;
  let b = order.find((x) => x.slug === slug);
  if (b) walk.standAt(b.id);
  else {
    walk.enter();
    try { b = forStall(await api.business(slug)); } catch (err) { return; } // keep the pre-built page
  }
  openProfile(b, order.includes(b) ? order : [b]);
})();
