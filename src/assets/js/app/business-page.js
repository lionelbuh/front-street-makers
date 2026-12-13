/*
 * Simple business page for chalet/?b=<slug> links and for businesses approved
 * since the last nightly build (served through the 404 page). Pre-built chalet
 * pages (chalet/<slug>/) use market-page.js instead.
 */
import { api } from './api.js';
import { $, esc, root, bootChrome, profileHtml } from './ui.js';

bootChrome();
const holder = $('#business');
const slug = holder.dataset.slug || new URLSearchParams(location.search).get('b') || '';
const prebuilt = Boolean(holder.querySelector('#profile-title'));
const home = root() || '/';

(async () => {
  if (!slug) {
    holder.innerHTML = `<h1>Choose a business</h1><p>Browse the <a href="${home}marketplace/">marketplace directory</a> to find local makers.</p>`;
    return;
  }
  try {
    const b = await api.business(slug);
    document.title = `${b.name} · ${b.type} in ${b.city}, CA · Front Street Makers`;
    // old business/ addresses and renamed businesses: show the current chalet address
    const here = `/chalet/${b.slug}/`;
    if (!location.search && !location.pathname.endsWith(here)) history.replaceState(null, '', location.pathname.replace(/\/(business|chalet)\/[a-z0-9-]+\/?$/, here));
    if (!prebuilt) {
      const desc = document.querySelector('meta[name="description"]');
      if (desc) desc.setAttribute('content', `${b.name}: ${b.summary}`);
    }
    holder.innerHTML = profileHtml(b, { titleTag: 'h1', withPageLink: false }) +
      `<p class="back-links"><a class="section-link" href="${home}marketplace/">← More local makers in the marketplace</a></p>`;
  } catch (err) {
    if (prebuilt) return; // keep the pre-built page if the live data can't be reached
    holder.innerHTML = `<h1>This business is not listed</h1><p>${esc(err.message)} It may have been renamed or removed. Browse the <a href="${home}marketplace/">marketplace directory</a>.</p>`;
  }
})();
