/* Shared UI pieces: escaping, profile rendering, directory cards, page chrome. */
import { CATEGORIES, KIND_BY_ID } from './catalog.js';
import { DEMO_MODE } from './config.js';
import { dayNumber, todayInTemecula, dayInTemecula } from './rotation.js';

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const root = () => document.documentElement.dataset.root || '';
export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
/** Only ever put http(s), mailto or tel links into href attributes. */
export function safeHref(url) {
  const s = String(url || '');
  return /^(https?:|mailto:|tel:)/i.test(s) ? esc(s) : '#';
}
/** Each business has its own chalet page: frontstreetmakers.com/chalet/<slug>/ */
export const businessHref = (b) => `${root()}chalet/${encodeURIComponent(b.slug)}/`;
export const chaletUrl = (b) => new URL(businessHref(b), location.href).href;

export function isNew(b, days = 30) {
  if (!b.publishedAt) return false;
  const age = dayNumber(todayInTemecula()) - dayNumber(dayInTemecula(b.publishedAt));
  return age >= 0 && age < days;
}

/* ---------------- profile ---------------- */
const LINKS = [
  ['website', 'Website'], ['order', 'Order online'], ['instagram', 'Instagram'], ['facebook', 'Facebook'],
  ['tiktok', 'TikTok'], ['email', 'Email'], ['phone', 'Call']
];
function linkHref(kind, v) {
  if (kind === 'email') return `mailto:${v}`;
  if (kind === 'phone') return `tel:${String(v).replace(/[^0-9+]/g, '')}`;
  return v;
}

export function profileHtml(b, { titleTag = 'h2', titleId = 'profile-title', withPageLink = true } = {}) {
  const cat = CATEGORIES[b.category] || { label: '' };
  const links = LINKS.filter(([k]) => b.links && b.links[k]);
  const photos = b.photos || [];
  let photosHtml = '';
  if (photos.length) {
    shownPhotos = photos.slice(0, 6);
    photosHtml = `<div class="photos photos--${Math.min(photos.length, 3)}${photos.length > 3 ? ' photos--many' : ''}" role="list" aria-label="Photos from ${esc(b.name)}">
      ${shownPhotos.map((p, i) => `<figure role="listitem" class="photo photo--${i}"><button type="button" class="photo-open" data-i="${i}" aria-label="View photo ${i + 1} of ${shownPhotos.length} full size"><img src="${safeHref(p.url)}" alt="${esc(p.alt || b.name)}" loading="lazy" decoding="async"></button></figure>`).join('')}
    </div>
    <p class="hint">Tap a photo to see it full size.</p>`;
  } else if (b.isDemo && window.TH && window.TH.renderGoodsVignette) {
    const st = b.stall || {};
    const flat = { ...b, display: st.display, colors: st.colors };
    photosHtml = `<div class="photos" role="list" aria-label="Photo placeholders">
      ${[0, 1, 2].map((k) => `<figure role="listitem" class="photo photo--placeholder photo--${k}">${window.TH.renderGoodsVignette(flat)}<figcaption>Business photo ${k + 1} goes here</figcaption></figure>`).join('')}
    </div>`;
  }
  const linkHtml = links.map(([k, label]) => b.isDemo
    ? `<span class="link-pill" aria-disabled="true">${label}<small>demo</small></span>`
    : `<a class="link-pill" href="${safeHref(linkHref(k, b.links[k]))}"${k === 'email' || k === 'phone' ? '' : ' target="_blank" rel="noopener"'}>${label}</a>`).join('');
  return `
    ${b.isDemo ? '<p class="demo-banner">Demo listing. This business is not real; it shows how a profile looks.</p>' : ''}
    <div class="profile-head">
      <span class="chip chip--${esc(b.category)}">${esc(cat.label)}</span>
      <${titleTag} id="${titleId}">${esc(b.name)}</${titleTag}>
      <p class="profile-type">${esc(b.type)}${isNew(b) ? ' <span class="badge-new">New</span>' : ''}</p>
    </div>
    <p class="profile-summary">${esc(b.summary)}</p>
    ${b.description ? `<div class="profile-description">${esc(b.description).split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('')}</div>` : ''}
    ${showcaseHtml(b)}
    ${photosHtml}
    <dl class="facts">
      <div><dt>Where</dt><dd>${esc(b.area || b.city)}</dd></div>
      <div><dt>What they offer</dt><dd>${esc((KIND_BY_ID[b.kind] || {}).label || b.type)}</dd></div>
    </dl>
    ${linkHtml ? `<div class="links">${linkHtml}</div>` : ''}
    <p class="profile-note">Contact the business directly to order or book. Front Street Makers never takes orders or payments, and home addresses are never published.</p>
    ${withPageLink && !b.isDemo ? `<p class="share-row"><button type="button" class="link-pill share-chalet" data-url="${esc(chaletUrl(b))}" data-name="${esc(b.name)}"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false"><path d="M12 3v12M7 8l5-5 5 5M5 13v7h14v-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>Share this Chalet</button> <span class="share-status" role="status"></span></p>` : ''}`;
}

function showcaseHtml(b) {
  const items = Array.isArray(b.showcase) ? b.showcase.slice(0, 4) : [];
  if (!items.length) return '';
  const until = items[0].ends ? new Date(items[0].ends + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' }) : '';
  return `<section class="showcase" aria-labelledby="showcase-title">
    <h3 id="showcase-title">This month on Front Street</h3>
    <ul class="showcase-grid">${items.map((p) => `<li><figure><img src="${safeHref(p.url)}" alt="${esc(p.name)}" loading="lazy" decoding="async"><figcaption><span>${esc(p.name)}</span>${p.price ? `<strong${String(p.price).length > 7 ? ' class="long"' : ''}>${esc(p.price)}</strong>` : ''}</figcaption></figure></li>`).join('')}</ul>
    ${until ? `<p class="hint">On show until ${esc(until)}. Contact ${esc(b.name)} directly to order.</p>` : ''}
  </section>`;
}

/* ---------------- photo viewer: every photo full size, one by one ---------------- */
let shownPhotos = [];
let viewer = null;
let viewerIndex = 0;
function buildViewer() {
  viewer = document.createElement('dialog');
  viewer.className = 'lightbox';
  viewer.setAttribute('aria-label', 'Photo viewer');
  viewer.innerHTML = `
    <button type="button" class="lb-close" aria-label="Close">×</button>
    <figure class="lb-figure"><img class="lb-img" alt=""><figcaption class="lb-count"></figcaption></figure>
    <button type="button" class="lb-nav lb-prev" aria-label="Previous photo">‹</button>
    <button type="button" class="lb-nav lb-next" aria-label="Next photo">›</button>`;
  document.body.appendChild(viewer);
  $('.lb-close', viewer).addEventListener('click', () => viewer.close());
  $('.lb-prev', viewer).addEventListener('click', () => showPhoto(viewerIndex - 1));
  $('.lb-next', viewer).addEventListener('click', () => showPhoto(viewerIndex + 1));
  viewer.addEventListener('click', (e) => { if (e.target === viewer) viewer.close(); });
  viewer.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); showPhoto(viewerIndex - 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); showPhoto(viewerIndex + 1); }
  });
  let startX = null;
  viewer.addEventListener('pointerdown', (e) => { startX = e.clientX; });
  viewer.addEventListener('pointerup', (e) => {
    if (startX == null) return;
    const dx = e.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 50) showPhoto(viewerIndex + (dx < 0 ? 1 : -1));
  });
}
function showPhoto(i) {
  const n = shownPhotos.length;
  viewerIndex = (i + n) % n;
  const p = shownPhotos[viewerIndex];
  const img = $('.lb-img', viewer);
  img.src = p.url;
  img.alt = p.alt || '';
  $('.lb-count', viewer).textContent = `${viewerIndex + 1} of ${n}`;
  $$('.lb-nav', viewer).forEach((b) => (b.hidden = n < 2));
}
export function openPhotoViewer(i) {
  if (!shownPhotos.length) return;
  if (!viewer) buildViewer();
  showPhoto(i);
  if (!viewer.open) viewer.showModal();
}
document.addEventListener('click', (e) => {
  const btn = e.target.closest('.photo-open');
  if (btn) openPhotoViewer(Number(btn.dataset.i));
});

/* ---------------- profile dialog (shared by street and directory) ---------------- */
let dialogList = [];
let dialogIndex = -1;
let onClose = null;
/*
 * Chalet addresses: opening a chalet puts its own address in the address bar
 * (chalet/<slug>/), so it can be shared or bookmarked; closing it, or the
 * phone's back button, returns to the street.
 */
let useUrls = false;
let pushed = false;
let titleBefore = '';
function showUrl(b) {
  if (!useUrls || !b || !b.slug) return;
  const url = chaletUrl(b);
  if (url === location.href.split('#')[0]) return;
  if (!pushed) {
    titleBefore = document.title;
    history.pushState({ chalet: b.slug }, '', url);
    pushed = true;
  } else history.replaceState({ chalet: b.slug }, '', url);
  document.title = `${b.name} · Front Street Makers`;
}
function leaveUrl() {
  if (!pushed) return;
  pushed = false;
  document.title = titleBefore;
  history.back();
}

/* "Share this chalet": the phone's share sheet, or copy the link */
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('.share-chalet');
  if (!btn) return;
  const url = btn.dataset.url;
  const status = btn.parentNode.querySelector('.share-status');
  if (navigator.share) {
    try { await navigator.share({ title: `${btn.dataset.name} · Front Street Makers`, url }); } catch (err) { /* closed the share sheet */ }
    return;
  }
  try { await navigator.clipboard.writeText(url); if (status) status.textContent = 'Link copied'; }
  catch (err) { if (status) status.textContent = url; }
});

export function setupProfileDialog({ onClosed, urls = false } = {}) {
  const dlg = $('#profile');
  if (!dlg) return;
  onClose = onClosed || null;
  useUrls = urls && Boolean(window.history && history.pushState);
  dlg.addEventListener('close', leaveUrl);
  window.addEventListener('popstate', () => { if (pushed && dlg.open) { pushed = false; document.title = titleBefore; dlg.close(); } });
  $('#profile-close').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  $('#profile-prev').addEventListener('click', () => openProfile(dialogList[(dialogIndex - 1 + dialogList.length) % dialogList.length], dialogList));
  $('#profile-next').addEventListener('click', () => openProfile(dialogList[(dialogIndex + 1) % dialogList.length], dialogList));
  dlg.addEventListener('close', () => { if (onClose && dialogIndex >= 0) onClose(dialogList[dialogIndex]); });
}

export function openProfile(b, list = [b]) {
  const dlg = $('#profile');
  dialogList = list;
  dialogIndex = list.indexOf(b);
  $('#profile-body').innerHTML = profileHtml(b);
  stepInside(dlg, b);
  dlg.setAttribute('aria-labelledby', 'profile-title');
  $('#profile-nav').hidden = list.length < 2;
  $('#profile-pos').textContent = `${dialogIndex + 1} of ${list.length}`;
  if (!dlg.open) dlg.showModal();
  $('.dialog-inner', dlg).scrollTop = 0;
  showUrl(b);
}

/*
 * "Inside the chalet": the profile opens like stepping into the stall. The
 * shutters swing open, the awning hangs at the top, the name is on a carved
 * sign, the story is a note pinned to the wall, photos hang in frames, the
 * facts are on a chalkboard and the contacts sit on the counter.
 */
function stepInside(dlg, b) {
  const st = b.stall || {};
  const c = Array.isArray(st.colors) && st.colors.length === 3 ? st.colors : ['#C8902E', '#F2E6CC', '#7C4A2A'];
  dlg.classList.add('inside');
  ['--c0', '--c1', '--c2'].forEach((v, i) => dlg.style.setProperty(v, c[i]));
  const inner = $('.dialog-inner', dlg);
  if (!$('.inside-awning', dlg)) inner.insertAdjacentHTML('afterbegin', '<div class="inside-awning" aria-hidden="true"></div>');
  const body = $('#profile-body');
  buildRoom(dlg, b, body);
  // the story on one pinned note
  const story = [$('.profile-summary', body), $('.profile-description', body)].filter(Boolean);
  if (story.length) {
    const note = document.createElement('div');
    note.className = 'inside-note';
    story[0].before(note);
    story.forEach((p) => note.appendChild(p));
  }
  // the contacts and the note on the counter
  const onCounter = [$('.links', body), $('.profile-note', body), $('.share-row', body)].filter(Boolean);
  if (onCounter.length) {
    const counter = document.createElement('div');
    counter.className = 'inside-counter';
    onCounter[0].before(counter);
    onCounter.forEach((p) => counter.appendChild(p));
  }
  // the shutters swing open, each time a stall is opened
  $$('.inside-doors', dlg).forEach((d) => d.parentNode.removeChild(d));
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    dlg.insertAdjacentHTML('beforeend', '<div class="inside-doors" aria-hidden="true"><span class="door l"></span><span class="door r"></span></div>');
    const doors = $('.inside-doors', dlg);
    setTimeout(() => { if (doors.parentNode) doors.parentNode.removeChild(doors); }, 1200);
  }
}
/*
 * A 3D room: back wall, two side walls, floor and an awning ceiling, drawn
 * with CSS 3D transforms. Up to six photos hang on the three walls.
 */
const WALLS_FOR = { 1: 'B', 2: 'BB', 3: 'BLR', 4: 'BBLR', 5: 'BBLLR', 6: 'BBLLRR' };
function buildRoom(dlg, b, body) {
  const figures = $$('.photos .photo', body).slice(0, 6);
  const room = document.createElement('div');
  room.className = 'room';
  room.innerHTML = `<div class="room-box">
      <div class="room-wall room-back"><div class="room-hang"></div><svg class="room-maker" viewBox="0 0 100 150" aria-hidden="true"><path d="M22,150 v-46 q0,-22 28,-24 q28,2 28,24 v46 Z" fill="#f4efe4" stroke="#33261d" stroke-width="2.4"/><path d="M34,150 v-50 h32 v50 Z" fill="var(--c0)" stroke="#33261d" stroke-width="2.4"/><path d="M38,88 q12,10 24,0" fill="none" stroke="#33261d" stroke-width="2.2"/><path d="M24,104 q-8,18 -2,34" fill="none" stroke="#f4efe4" stroke-width="11" stroke-linecap="round"/><path d="M24,104 q-8,18 -2,34" fill="none" stroke="#33261d" stroke-width="2.4" stroke-linecap="round" opacity=".55"/><g class="room-wave"><path d="M76,102 q14,-14 12,-34" fill="none" stroke="#f4efe4" stroke-width="11" stroke-linecap="round"/><circle cx="88" cy="64" r="7" fill="#d9a27a" stroke="#33261d" stroke-width="2.2"/></g><circle cx="50" cy="50" r="24" fill="#d9a27a" stroke="#33261d" stroke-width="2.4"/><path d="M26,48 q0,-26 24,-26 q24,0 24,24 q-6,-8 -14,-8 q-4,-6 -10,-4 q-6,-4 -12,2 q-6,0 -12,12 Z" fill="#5a3d29" stroke="#33261d" stroke-width="2.2"/><circle cx="41" cy="52" r="2.6" fill="#2a2420"/><circle cx="59" cy="52" r="2.6" fill="#2a2420"/><circle cx="36" cy="60" r="4.2" fill="#ec8b7b" opacity=".5"/><circle cx="64" cy="60" r="4.2" fill="#ec8b7b" opacity=".5"/><path d="M43,62 q7,7 14,0" fill="none" stroke="#2a2420" stroke-width="2.2" stroke-linecap="round"/></svg><div class="room-counter"><span class="room-sign">${esc(b.name)}</span></div><svg class="room-plant l" viewBox="0 0 60 70" aria-hidden="true"><path d="M14,40 h32 l-4,28 h-24 Z" fill="#b8643f" stroke="#5e4430" stroke-width="2"/><path d="M30,40 q-18,-10 -16,-30 q14,6 16,30 Z M30,40 q18,-10 16,-30 q-14,6 -16,30 Z M30,40 q-2,-22 0,-36 q4,16 0,36 Z" fill="#6f9a5a" stroke="#3f5b33" stroke-width="1.6"/></svg><svg class="room-plant r" viewBox="0 0 60 70" aria-hidden="true"><path d="M14,40 h32 l-4,28 h-24 Z" fill="#b8643f" stroke="#5e4430" stroke-width="2"/><path d="M30,40 q-18,-10 -16,-30 q14,6 16,30 Z M30,40 q18,-10 16,-30 q-14,6 -16,30 Z M30,40 q-2,-22 0,-36 q4,16 0,36 Z" fill="#6f9a5a" stroke="#3f5b33" stroke-width="1.6"/></svg></div>
      <div class="room-wall room-left"><div class="room-hang"></div></div>
      <div class="room-wall room-right"><div class="room-hang"></div></div>
      <div class="room-floor"></div><div class="room-ceiling"></div><div class="room-lantern" aria-hidden="true"><span class="rl-cord"></span><svg viewBox="0 0 40 56"><path d="M12,8 h16 l4,8 h-24 Z" fill="#3a3632"/><rect x="9" y="16" width="22" height="30" rx="4" fill="#ffe2a3" stroke="#3a3632" stroke-width="3"/><path d="M20,16 v30 M9,31 h22" stroke="#3a3632" stroke-width="2"/><path d="M10,46 h20 l-3,6 h-14 Z" fill="#3a3632"/></svg><span class="rl-glow"></span></div><svg class="room-crate" viewBox="0 0 80 70" aria-hidden="true"><rect x="4" y="20" width="72" height="48" fill="#a9794e" stroke="#5e4430" stroke-width="3"/><path d="M4,36 h72 M4,52 h72" stroke="#5e4430" stroke-width="2"/><rect x="14" y="4" width="52" height="18" fill="#c59b6a" stroke="#5e4430" stroke-width="3"/></svg>
    </div>`;
  const plan = WALLS_FOR[figures.length] || '';
  const wall = { B: $('.room-back .room-hang', room), L: $('.room-left .room-hang', room), R: $('.room-right .room-hang', room) };
  figures.forEach((f, i) => wall[plan[i]].appendChild(f));
  const photos = $('.photos', body);
  if (photos) photos.parentNode.removeChild(photos);
  body.prepend(room);
  // size the box to the frame: the front opening is the room's own size
  const fit = () => {
    const w = room.clientWidth, h = room.clientHeight;
    room.style.setProperty('--w', w + 'px');
    room.style.setProperty('--h', h + 'px');
    room.style.setProperty('--d', Math.round(w * 0.95) + 'px');
  };
  fit();
  requestAnimationFrame(fit);
  if (window.ResizeObserver) new ResizeObserver(fit).observe(room);
}

function leaveInside(dlg) {
  dlg.classList.remove('inside');
  $$('.inside-awning, .inside-doors', dlg).forEach((n) => n.parentNode.removeChild(n));
}

export function openFreeStall() {
  const dlg = $('#profile');
  leaveInside(dlg);
  dialogIndex = -1;
  $('#profile-body').innerHTML = `
    <div class="profile-head">
      <span class="chip chip--open">Open Chalet</span>
      <h2 id="profile-title">This Chalet is waiting for a local business</h2>
    </div>
    <p class="profile-summary"><span class="free-badge">100% free</span> Listings on Front Street Makers cost nothing: no sign-up fee, subscription, commission or paid ranking.</p>
    <ul class="cats">
      <li><span class="chip chip--home">${CATEGORIES.home.label}</span> ${esc(CATEGORIES.home.blurb)}</li>
      <li><span class="chip chip--micro">${CATEGORIES.micro.label}</span> ${esc(CATEGORIES.micro.blurb)}</li>
    </ul>
    <p><a class="btn" href="${root()}get-listed/">Join Front Street for free</a></p>`;
  $('#profile-nav').hidden = true;
  if (!dlg.open) dlg.showModal();
}

/* ---------------- directory card ---------------- */
export function cardHtml(b, { featured = false } = {}) {
  const cat = CATEGORIES[b.category] || { short: '' };
  const thumb = b.photos && b.photos[0] ? `<img class="biz-thumb" src="${safeHref(b.photos[0].url)}" alt="" loading="lazy" decoding="async">` : '';
  const products = Array.isArray(b.showcase) ? Math.min(b.showcase.length, 4) : 0;
  return `<article class="biz-card${thumb ? ' biz-card--photo' : ''}">
    ${thumb}
    <div class="biz-body">
      <p class="card-kicker">${esc(cat.short)} · ${esc(b.city)}</p>
      <h3 class="biz-name"><button type="button" class="biz-open" data-id="${esc(b.id)}">${esc(b.name)}</button></h3>
      <p class="biz-type">${esc(b.type)}</p>
      <p class="biz-summary">${esc(b.summary)}</p>
      ${products ? `<p class="biz-products">${products} product${products > 1 ? 's' : ''} with prices</p>` : ''}
      <p class="biz-badges">${featured ? '<span class="badge-street">On the street today</span>' : ''}${isNew(b) ? '<span class="badge-new">New</span>' : ''}${b.isDemo ? '<span class="badge-demo">Demo</span>' : ''}</p>
      <button type="button" class="biz-open section-link biz-enter" data-id="${esc(b.id)}" aria-label="Step inside the Chalet of ${esc(b.name)}">Step inside the Chalet →</button>
    </div>
  </article>`;
}

/* ---------------- page chrome ---------------- */
export function bootChrome() {
  try {
    const label = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'America/Los_Angeles' });
    $$('#today, .js-today').forEach((el) => (el.textContent = label));
  } catch { /* keep static */ }
  // mobile menu
  const toggle = $('.nav-toggle');
  if (toggle) {
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', String(open));
      document.body.classList.toggle('nav-open', open);
    });
  }
  if (DEMO_MODE) {
    const bar = document.createElement('p');
    bar.className = 'demo-mode-bar';
    bar.innerHTML = '<strong>Demo mode.</strong> Sample businesses only; forms and the admin dashboard keep everything in this browser until the live service is connected.';
    document.body.prepend(bar);
  }
}

export function showFieldErrors(form, fields) {
  $$('.field-error', form).forEach((n) => n.remove());
  $$('[aria-invalid="true"]', form).forEach((n) => n.removeAttribute('aria-invalid'));
  let first = null;
  for (const [name, message] of Object.entries(fields || {})) {
    const input = form.querySelector(`[name="${name}"]`);
    const holder = input ? input.closest('.field, fieldset') || input.parentElement : null;
    if (!holder) continue;
    const p = document.createElement('p');
    p.className = 'field-error';
    p.id = `err-${name}`;
    p.textContent = message;
    holder.appendChild(p);
    if (input) {
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', p.id);
      first = first || input;
    }
  }
  if (first) first.focus();
}
