/* Admin dashboard: review applications, edit profiles, publish, tune the daily rotation. */
import { api, forStall } from './api.js';
import { DEMO_MODE } from './config.js';
import { CATEGORIES, KINDS, KIND_BY_ID, CITIES, LICENSE_OPTIONS, STATUSES, STALL_PALETTES, ROOFS, VALANCES } from './catalog.js';
import { todayInTemecula, addDays, MAX_FEATURED, SHOWCASE_MAX } from './rotation.js';
import { $, $$, esc, root, bootChrome, showFieldErrors } from './ui.js';

bootChrome();
const A = api.admin;
const DISPLAYS = [...new Set([...KINDS.map((k) => k.display), 'sweets'])];
const STATUS_LABEL = Object.fromEntries(STATUSES.map((s) => [s.id, s.label]));
const LICENSE_LABEL = Object.fromEntries(LICENSE_OPTIONS.map((o) => [o.id, o.label]));
const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—');
const fmtDay = (d) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—');
// resize a photo to a JPEG before upload (full size for the profile, small for the street)
async function jpeg(file, max, quality) {
  const bitmap = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * k);
  canvas.height = Math.round(bitmap.height * k);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((r) => canvas.toBlob(r, 'image/jpeg', quality));
}
const opt = (value, label, current) => `<option value="${esc(value)}"${value === current ? ' selected' : ''}>${esc(label)}</option>`;

let state = { tab: 'applications', status: '', query: '', rows: [], counts: {}, current: null, settings: null };

/* ---------------- sign in ---------------- */
function showLogin(message = '') {
  $('#admin-app').hidden = true;
  const box = $('#admin-login');
  box.hidden = false;
  $('#login-error').textContent = message;
  if (DEMO_MODE) $('#login-hint').hidden = false;
  $('#login-password').focus();
}
$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await A.login($('#login-password').value);
    $('#login-password').value = '';
    showApp();
  } catch (err) { $('#login-error').textContent = err.message; }
});
$('#logout').addEventListener('click', () => { A.logout(); showLogin('Signed out.'); });

async function guard(fn) {
  try { return await fn(); } catch (err) {
    if (err.status === 401) showLogin('Your session ended. Please sign in again.');
    else toast(err.message, true);
    throw err;
  }
}
function toast(msg, isError = false) {
  const t = $('#admin-toast');
  t.textContent = msg;
  t.className = 'admin-toast' + (isError ? ' admin-toast--error' : '');
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.hidden = true), 3500);
}

function showApp() {
  $('#admin-login').hidden = true;
  $('#admin-app').hidden = false;
  if (DEMO_MODE) $('#demo-reset').hidden = false;
  switchTab(state.tab);
}
$$('.admin-tabs button').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));
function switchTab(tab) {
  state.tab = tab;
  $$('.admin-tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  $$('.admin-panel').forEach((p) => (p.hidden = p.dataset.panel !== tab));
  if (tab === 'applications') loadList();
  if (tab === 'rotation') loadRotation();
  if (tab === 'reminders') loadReminders();
  if (tab === 'seasons') loadSeasons();
}
$('#demo-reset').addEventListener('click', () => { A.resetDemo(); toast('Demo data restored.'); switchTab(state.tab); });

/* ---------------- applications list ---------------- */
async function loadList() {
  const out = await guard(() => A.list(''));
  state.rows = out.businesses;
  state.counts = out.counts;
  renderFilters();
  renderList();
}
function renderFilters() {
  const total = Object.values(state.counts).reduce((a, b) => a + b, 0);
  $('#status-filters').innerHTML = [`<button type="button" data-status="" aria-pressed="${state.status === ''}">All <span>${total}</span></button>`,
    ...STATUSES.map((s) => `<button type="button" data-status="${s.id}" aria-pressed="${state.status === s.id}" class="st-${s.id}">${esc(s.label)} <span>${state.counts[s.id] || 0}</span></button>`)].join('');
}
$('#status-filters').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  state.status = b.dataset.status;
  renderFilters();
  renderList();
});
$('#admin-search').addEventListener('input', (e) => { state.query = e.target.value.toLowerCase(); renderList(); });
function renderList() {
  const rows = state.rows.filter((r) => (!state.status || r.status === state.status) &&
    (!state.query || `${r.name} ${r.first_name} ${r.city}`.toLowerCase().includes(state.query)));
  $('#app-list').innerHTML = rows.length ? rows.map((r) => `
    <tr data-id="${esc(r.id)}"${state.current && state.current.business.id === r.id ? ' aria-current="true"' : ''}>
      <td><button type="button" class="row-open">${esc(r.name)}</button><span class="row-sub">${esc(r.first_name)}</span></td>
      <td>${esc((CATEGORIES[r.category] || {}).short || '')}</td>
      <td>${esc(r.city || '')}</td>
      <td class="lic lic-${esc(r.license_status)}">${esc(shortLicense(r.license_status))}${r.wants_help ? ' · wants help' : ''}</td>
      <td><span class="status-pill st-${esc(r.status)}">${esc(STATUS_LABEL[r.status])}</span></td>
      <td class="num">${fmtDate(r.created_at)}</td>
    </tr>`).join('') : '<tr><td colspan="6" class="empty-state">No application matches.</td></tr>';
}
const shortLicense = (id) => ({ ready: 'Has licenses', unsure: 'Not sure', started: 'In progress', not_started: 'Not started', not_required: 'Believes none needed' }[id] || id);
$('#app-list').addEventListener('click', (e) => {
  const tr = e.target.closest('tr[data-id]');
  if (tr) openDetail(tr.dataset.id);
});

/* ---------------- application detail ---------------- */
async function openDetail(id) {
  const out = await guard(() => A.get(id));
  state.current = out;
  if (!state.settings) state.settings = (await guard(() => A.settings())).settings;
  renderDetail();
  renderList();
  const panel = $('#detail');
  panel.hidden = false;
  panel.focus();
  if (window.matchMedia('(max-width: 900px)').matches) panel.scrollIntoView({ block: 'start' });
}
function field(name, label, value, { type = 'text', max, rows, hint = '' } = {}) {
  const v = esc(value || '');
  const input = rows
    ? `<textarea id="d-${name}" name="${name}" rows="${rows}"${max ? ` maxlength="${max}"` : ''}>${v}</textarea>`
    : `<input id="d-${name}" name="${name}" type="${type}" value="${v}"${max ? ` maxlength="${max}"` : ''}>`;
  return `<div class="field"><label for="d-${name}">${label}</label>${input}${hint ? `<p class="hint">${hint}</p>` : ''}</div>`;
}
function renderDetail() {
  const { business: b, photos, history } = state.current;
  const showcase = state.current.showcase || [];
  const activeSc = showcase.filter((p) => p.active);
  const lastSc = showcase.find((p) => !p.active);
  const st = b.stall || {};
  const pins = (state.settings.pins || []).filter((p) => p.id === b.id);
  $('#detail').innerHTML = `
  <form id="detail-form" class="detail-form" novalidate>
    <header class="detail-head">
      <div>
        <p class="card-kicker">${esc((CATEGORIES[b.category] || {}).label || '')} · applied ${fmtDate(b.created_at)}</p>
        <h2>${esc(b.name)}</h2>
        ${b.status === 'approved' ? `<p><a href="${root()}chalet/${encodeURIComponent(b.slug)}/" target="_blank">View the public page</a></p>` : '<p class="hint">Not public. Only “Approved for Publication” appears on the site.</p>'}
      </div>
      <button type="button" class="btn btn-ghost" id="detail-close">Close</button>
    </header>

    <section class="detail-sec detail-review">
      <h3>Review</h3>
      <div class="field"><label for="d-status">Status</label>
        <select id="d-status" name="status">${STATUSES.map((s) => opt(s.id, s.label, b.status)).join('')}</select></div>
      <div class="private-box">
        <p class="private-tag">Private · the only private details we keep</p>
        <dl class="kv">
          <div><dt>First name</dt><dd>${esc(b.first_name)}</dd></div>
          <div><dt>Reach them via</dt><dd>${esc([b.public_email, b.public_phone, b.instagram, b.facebook, b.tiktok, b.website].filter(Boolean).join(' · ') || '—')}</dd></div>
          <div><dt>Licensing</dt><dd>${esc(LICENSE_LABEL[b.license_status] || b.license_status)}</dd></div>
          <div><dt>Wants guidance</dt><dd>${b.wants_help ? 'Yes, would appreciate guidance' : 'No, handling it'}</dd></div>
          <div><dt>Independent</dt><dd>${b.independent_ok ? 'Confirmed owner-operated, not a franchise or chain' : 'Not confirmed'}</dd></div>
        </dl>
        ${field('notes', 'Internal notes', b.notes, { rows: 4, max: 8000, hint: 'For the review team only.' })}
      </div>
    </section>

    <section class="detail-sec">
      <h3>Public profile</h3>
      ${field('name', 'Business name', b.name, { max: 80 })}
      <div class="field-row">
        <div class="field"><label for="d-category">Category</label><select id="d-category" name="category">${Object.entries(CATEGORIES).map(([id, c]) => opt(id, c.label, b.category)).join('')}</select></div>
        <div class="field"><label for="d-kind">What they offer</label><select id="d-kind" name="kind">${KINDS.map((k) => opt(k.id, k.label, b.kind)).join('')}</select></div>
      </div>
      ${field('type_label', 'Short description line', b.type_label, { max: 80, hint: 'For example “Home bakery · Cottage Food”.' })}
      ${field('summary', 'One-sentence summary', b.summary, { max: 160 })}
      ${field('description', 'Description', b.description, { rows: 5, max: 1500 })}
      <div class="field-row">
        <div class="field"><label for="d-city">City</label><select id="d-city" name="city">${[...CITIES.filter((c) => c !== 'Other'), ...(CITIES.includes(b.city) ? [] : [b.city])].map((c) => opt(c, c, b.city)).join('')}</select></div>
        ${field('area', 'Service area (no home address)', b.area, { max: 160 })}
      </div>
      <div class="field-row">
        ${field('website', 'Website', b.website, { type: 'url' })}
        ${field('order_url', 'Order or booking link', b.order_url, { type: 'url' })}
      </div>
      <div class="field-row">
        ${field('instagram', 'Instagram', b.instagram)}
        ${field('facebook', 'Facebook', b.facebook)}
        ${field('tiktok', 'TikTok', b.tiktok)}
      </div>
      <div class="field-row">
        ${field('public_email', 'Public email', b.public_email, { type: 'email' })}
        ${field('public_phone', 'Public phone', b.public_phone, { type: 'tel' })}
      </div>
    </section>

    <section class="detail-sec">
      <h3>Stall on the street</h3>
      <div class="stall-editor">
        <div class="stall-preview" id="stall-preview" aria-hidden="true"></div>
        <div>
          <div class="field-row">
            <div class="field"><label for="d-display">Goods on display</label><select id="d-display" name="stall_display">${DISPLAYS.map((d) => opt(d, d, st.display)).join('')}</select></div>
            <div class="field"><label for="d-roof">Roof</label><select id="d-roof" name="stall_roof">${ROOFS.map((r) => opt(r, r, st.roof)).join('')}</select></div>
            <div class="field"><label for="d-valance">Awning edge</label><select id="d-valance" name="stall_valance">${VALANCES.map((v) => opt(v, v, st.valance)).join('')}</select></div>
          </div>
          <fieldset class="palette"><legend>Colors</legend>
            ${STALL_PALETTES.map((p, i) => `<label class="swatch"><input type="radio" name="stall_palette" value="${i}"${JSON.stringify(p).toLowerCase() === JSON.stringify(st.colors || []).toLowerCase() ? ' checked' : ''}><span style="background:linear-gradient(90deg,${p[0]} 0 33%,${p[1]} 33% 66%,${p[2]} 66%)"></span><span class="visually-hidden">Palette ${i + 1}</span></label>`).join('')}
          </fieldset>
          ${field('stall_chalk', 'Chalkboard words (optional)', st.chalk, { max: 24, hint: 'Two short words, for example “Fresh loaves”.' })}
        </div>
      </div>
    </section>

    <section class="detail-sec">
      <h3>Photos</h3>
      <ul class="admin-photos">${photos.map((p) => `<li><img src="${esc(A.photoUrl(p.url))}" alt="${esc(p.alt)}"><button type="button" class="link-button" data-photo="${esc(p.id)}">Remove</button></li>`).join('') || '<li class="hint">No photos yet.</li>'}</ul>
      <label class="btn btn-ghost file-btn">Add photos<input type="file" id="d-photos" accept="image/jpeg,image/png,image/webp" multiple></label>
    </section>

    <section class="detail-sec" id="showcase-sec">
      <h3>Products beside the chalet</h3>
      <p class="hint">Up to ${SHOWCASE_MAX} products, shown one at a time in the chalet window and on the profile. ${activeSc.length ? `On show until <strong>${fmtDay(activeSc[0].ends)}</strong>.` : lastSc ? `The last showcase ended on ${fmtDay(lastSc.ends)}.` : 'No products yet.'}</p>
      <ul class="showcase-admin">${activeSc.map((p) => `<li><img src="${esc(A.photoUrl(p.thumb))}" alt=""><span><strong>${esc(p.name)}</strong>${p.price ? ` · ${esc(p.price)}` : ''}</span><button type="button" class="link-button" data-sc-del="${esc(p.id)}">Remove</button></li>`).join('')}</ul>
      ${activeSc.length < SHOWCASE_MAX ? `<div class="showcase-add">
        <div class="field"><label for="sc_name">Product name</label><input id="sc_name" maxlength="60" placeholder="Photo magnet set"></div>
        <div class="field"><label for="sc_price">Price (optional)</label><input id="sc_price" maxlength="24" placeholder="$18"></div>
        <div class="field"><label for="sc_photo">Photo</label><input id="sc_photo" type="file" accept="image/jpeg,image/png,image/webp"></div>
        <button type="button" class="btn btn-ghost" id="sc-add">Add product</button>
      </div>` : ''}
      ${activeSc.length ? '<p><button type="button" class="link-button" id="sc-renew">Keep these products for another full period</button></p>' : ''}
    </section>

    <section class="detail-sec">
      <h3>Feature on the street</h3>
      <label class="check"><input type="checkbox" id="always-toggle"${(state.settings.always || []).includes(b.id) ? ' checked' : ''}> <span><strong>Always on the street</strong>: every day, in a different spot, on top of the daily rotation (up to 2 businesses).</span></label>
      <p class="hint">Or pin it for chosen days only (an event, an opening): it then stands on the street ahead of the rotation.</p>
      <ul class="pin-list">${pins.map((p, i) => `<li>${esc(p.from)} → ${esc(p.to)} <button type="button" class="link-button" data-unpin="${i}">Remove</button></li>`).join('') || '<li class="hint">Not pinned.</li>'}</ul>
      <div class="field-row field-row--end">
        <div class="field"><label for="pin-from">From</label><input type="date" id="pin-from" value="${todayInTemecula()}"></div>
        <div class="field"><label for="pin-to">To</label><input type="date" id="pin-to" value="${todayInTemecula()}"></div>
        <button type="button" class="btn btn-ghost" id="pin-add">Pin</button>
      </div>
    </section>

    <section class="detail-sec">
      <h3>History</h3>
      <ol class="history">${(history || []).map((h) => `<li><span class="num">${fmtDate(h.at)}</span> ${esc(h.action)} <span class="hint">${esc(h.detail || '')}</span></li>`).join('')}</ol>
    </section>

    <div class="detail-actions">
      <button type="submit" class="btn">Save changes</button>
      <span id="detail-status" role="status"></span>
      <span class="spacer"></span>
      <button type="button" class="link-button danger" id="detail-delete">Delete this business…</button>
    </div>
    <div class="confirm" id="delete-confirm" hidden>
      <p>Delete <strong>${esc(b.name)}</strong> and its photos permanently? This cannot be undone.</p>
      <button type="button" class="btn danger-btn" id="delete-yes">Delete permanently</button>
      <button type="button" class="btn btn-ghost" id="delete-no">Keep it</button>
    </div>
  </form>`;
  bindDetail();
  updatePreview();
}

function formPatch(form) {
  const f = new FormData(form);
  const patch = {};
  for (const k of ['status', 'notes', 'name', 'category', 'kind', 'type_label', 'summary', 'description', 'city', 'area', 'website', 'order_url', 'instagram', 'facebook', 'tiktok', 'public_email', 'public_phone']) patch[k] = f.get(k) || '';
  const pal = f.get('stall_palette');
  patch.stall = {
    display: f.get('stall_display'), roof: f.get('stall_roof'), valance: f.get('stall_valance'), chalk: f.get('stall_chalk') || '',
    ...(pal != null ? { colors: STALL_PALETTES[Number(pal)] } : {})
  };
  return patch;
}
function updatePreview() {
  const form = $('#detail-form');
  if (!form || !window.TH || !window.TH.renderStall) return;
  const p = formPatch(form);
  const b = state.current.business;
  const st = { ...(b.stall || {}), ...p.stall };
  $('#stall-preview').innerHTML = window.TH.renderChalet(forStall({ id: b.id, name: p.name || b.name, category: p.category, stall: st, isDemo: false }));
}
function bindDetail() {
  const form = $('#detail-form');
  const b = state.current.business;
  form.addEventListener('input', (e) => { if (/^(stall_|name|category)/.test(e.target.name)) updatePreview(); });
  form.addEventListener('change', (e) => { if (/^(stall_|category)/.test(e.target.name)) updatePreview(); });
  $('#detail-close').addEventListener('click', () => { $('#detail').hidden = true; state.current = null; renderList(); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    showFieldErrors(form, {});
    $('#detail-status').textContent = 'Saving…';
    try {
      await A.update(b.id, formPatch(form));
      $('#detail-status').textContent = '';
      toast(form.status.value === 'approved' ? 'Saved. This business is published.' : 'Saved.');
      await loadList();
      await openDetail(b.id);
    } catch (err) {
      $('#detail-status').textContent = err.message;
      if (err.fields) showFieldErrors(form, err.fields);
    }
  });
  $('#d-photos').addEventListener('change', async (e) => {
    const fd = new FormData();
    [...e.target.files].forEach((f) => fd.append('photos', f));
    await guard(() => A.addPhotos(b.id, fd));
    toast('Photos added.');
    openDetail(b.id);
  });
  $$('[data-photo]', form).forEach((btn) => btn.addEventListener('click', async () => {
    await guard(() => A.deletePhoto(b.id, btn.dataset.photo));
    toast('Photo removed.');
    openDetail(b.id);
  }));
  const scAdd = $('#sc-add');
  if (scAdd) scAdd.addEventListener('click', async () => {
    const file = $('#sc_photo').files[0];
    const sec = $('#showcase-sec');
    showFieldErrors(sec, {});
    const fd = new FormData();
    fd.append('name', $('#sc_name').value);
    fd.append('price', $('#sc_price').value);
    if (file) {
      try {
        fd.append('photo', await jpeg(file, 1200, 0.85), 'product.jpg');
        fd.append('thumb', await jpeg(file, 360, 0.8), 'product-t.jpg');
      } catch { showFieldErrors(sec, { sc_photo: 'This photo could not be read. Please use a JPEG or PNG.' }); return; }
    }
    scAdd.disabled = true;
    try {
      const r = await A.addShowcase(b.id, fd);
      toast(`Product added. On show until ${fmtDay(r.ends)}.`);
      openDetail(b.id);
    } catch (err) {
      scAdd.disabled = false;
      if (err.fields) showFieldErrors(sec, err.fields); else toast(err.message, true);
    }
  });
  $$('[data-sc-del]', form).forEach((btn) => btn.addEventListener('click', async () => {
    await guard(() => A.deleteShowcase(b.id, btn.dataset.scDel));
    toast('Product removed.');
    openDetail(b.id);
  }));
  const scRenew = $('#sc-renew');
  if (scRenew) scRenew.addEventListener('click', async () => {
    const r = await guard(() => A.renewShowcase(b.id));
    toast(`Renewed. On show until ${fmtDay(r.ends)}.`);
    openDetail(b.id);
  });
  $('#always-toggle').addEventListener('change', async (e) => {
    const current = state.settings.always || [];
    if (e.target.checked && current.length >= 2) {
      e.target.checked = false;
      toast('Two businesses are already always on the street. Remove one first (Daily rotation tab).', true);
      return;
    }
    const always = e.target.checked ? [...current, b.id] : current.filter((id) => id !== b.id);
    state.settings = (await guard(() => A.saveSettings({ ...state.settings, always }))).settings;
    toast(e.target.checked ? (b.status === 'approved' ? 'Now on the street every day.' : 'Saved. It will be on the street every day once approved.') : 'Back in the normal rotation.');
  });
  $('#pin-add').addEventListener('click', async () => {
    const from = $('#pin-from').value, to = $('#pin-to').value;
    if (!from || !to || to < from) { toast('Choose a start date and an end date on or after it.', true); return; }
    const s = { ...state.settings, pins: [...(state.settings.pins || []), { id: b.id, from, to }] };
    state.settings = (await guard(() => A.saveSettings(s))).settings;
    toast(b.status === 'approved' ? 'Pinned.' : 'Pinned. It appears on the street once approved.');
    renderDetail();
  });
  $$('[data-unpin]', form).forEach((btn) => btn.addEventListener('click', async () => {
    const mine = (state.settings.pins || []).filter((p) => p.id === b.id);
    const target = mine[Number(btn.dataset.unpin)];
    const s = { ...state.settings, pins: state.settings.pins.filter((p) => p !== target) };
    state.settings = (await guard(() => A.saveSettings(s))).settings;
    renderDetail();
  }));
  $('#detail-delete').addEventListener('click', () => { $('#delete-confirm').hidden = false; $('#delete-no').focus(); });
  $('#delete-no').addEventListener('click', () => { $('#delete-confirm').hidden = true; });
  $('#delete-yes').addEventListener('click', async () => {
    await guard(() => A.remove(b.id));
    toast('Deleted.');
    $('#detail').hidden = true;
    state.current = null;
    loadList();
  });
}

/* ---------------- daily rotation ---------------- */
async function loadRotation() {
  const [{ settings }, preview] = await Promise.all([guard(() => A.settings()), guard(() => A.rotation(7))]);
  state.settings = settings;
  const form = $('#rotation-form');
  form.count.value = settings.count;
  form.count.max = MAX_FEATURED;
  form.newDays.value = settings.newDays;
  form.newMax.value = settings.newMax;
  $('#count-out').textContent = settings.count;
  const names = new Map();
  preview.days.forEach((d) => d.featured.forEach((f) => names.set(f.id, f.name)));
  $('#always-list').innerHTML = (settings.always || []).length
    ? settings.always.map((id) => `<li>${esc(names.get(id) || id)} <button type="button" class="link-button" data-always="${esc(id)}">Remove</button></li>`).join('')
    : '<li class="hint">None. Tick “Always on the street” on a business to add it.</li>';
  $('#pins').innerHTML = settings.pins.length
    ? settings.pins.map((p, i) => `<li>${esc(names.get(p.id) || p.id)} · ${esc(p.from)} → ${esc(p.to)} <button type="button" class="link-button" data-pin="${i}">Remove</button></li>`).join('')
    : '<li class="hint">No manual pins. Pin a business from its application.</li>';
  $('#approved-count').textContent = preview.approved;
  $('#rotation-preview').innerHTML = preview.days.map((d) => `
    <tr><th scope="row" class="num">${new Date(d.date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</th>
    <td>${d.featured.map((f) => `<span class="feat feat-${f.reason}" title="${f.reason}">${esc(f.name)}</span>`).join(' ') || '<span class="hint">No approved businesses yet.</span>'}</td></tr>`).join('');
}
$('#rotation-form').addEventListener('input', (e) => { if (e.target.name === 'count') $('#count-out').textContent = e.target.value; });
$('#rotation-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  state.settings = (await guard(() => A.saveSettings({ ...state.settings, count: f.count.value, newDays: f.newDays.value, newMax: f.newMax.value }))).settings;
  toast('Rotation saved.');
  loadRotation();
});
$('#test-email').addEventListener('click', async () => {
  const out = $('#test-email-result');
  out.textContent = 'Sending…';
  const r = await guard(() => A.testEmail());
  out.textContent = r.ok ? `Sent to ${r.to} from ${r.from}. Check the inbox (and spam).` : r.error;
});
$('#tidy-slugs').addEventListener('click', async () => {
  const out = $('#tidy-slugs-result');
  out.textContent = 'Tidying…';
  const { changed } = await guard(() => A.tidySlugs());
  out.innerHTML = changed.length
    ? `Changed ${changed.length}: ` + changed.map((c) => `${esc(c.name)} <code>${esc(c.from)}</code> → <code>${esc(c.to)}</code>`).join('; ')
    : 'All web addresses are already tidy.';
});
$('#reshuffle').addEventListener('click', async () => {
  state.settings = (await guard(() => A.saveSettings({ ...state.settings, seed: Math.random().toString(36).slice(2, 10) }))).settings;
  toast('New order saved. Fair rotation restarts from this order.');
  loadRotation();
});
$('#always-list').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-always]');
  if (!b) return;
  const always = (state.settings.always || []).filter((id) => id !== b.dataset.always);
  state.settings = (await guard(() => A.saveSettings({ ...state.settings, always }))).settings;
  loadRotation();
});
$('#pins').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-pin]');
  if (!b) return;
  const pins = state.settings.pins.filter((_, i) => i !== Number(b.dataset.pin));
  state.settings = (await guard(() => A.saveSettings({ ...state.settings, pins }))).settings;
  loadRotation();
});

/* ---------------- start ---------------- */
if (A.signedIn()) showApp(); else showLogin();

/* ---------------- reminders: ask businesses for new products ---------------- */
const REMINDER_STATE = { ending: 'Ends soon', ended: 'Ended', never: 'No products yet', active: 'On show' };
function reminderMessage(r) {
  const greet = `Hi ${r.name}!`;
  if (r.state === 'ending') return `${greet} Your products on Front Street Makers are on show until ${fmtDay(r.ends)}. Would you like to send up to ${SHOWCASE_MAX} new products for next month? Just reply with a photo, a name and a price for each. It's free, as always.`;
  if (r.state === 'ended') return `${greet} Your products on Front Street Makers finished their month on ${fmtDay(r.ends)}. Would you like to send up to ${SHOWCASE_MAX} new products? Just reply with a photo, a name and a price for each. It's free, as always.`;
  return `${greet} You can now show up to ${SHOWCASE_MAX} products beside your chalet on Front Street Makers, one at a time, for a month. Just reply with a photo, a name and a price for each. It's free, as always.`;
}
async function loadReminders() {
  const out = await guard(() => A.reminders());
  if (!state.settings) state.settings = (await guard(() => A.settings())).settings;
  $('#showcase-days').value = state.settings.showcaseDays || 28;
  $('#remind-days').textContent = String(out.remindDays);
  state.reminders = out.reminders;
  const due = out.reminders.filter((r) => r.state === 'ending' || r.state === 'ended').length;
  const badge = $('#reminder-count');
  badge.hidden = !due;
  badge.textContent = String(due);
  $('#reminder-list').innerHTML = out.reminders.length ? out.reminders.map((r, i) => {
    const c = r.contacts;
    const contact = [c.instagram && `<a href="${esc(c.instagram)}" target="_blank" rel="noopener">Instagram</a>`, c.email && `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>`,
      c.phone && esc(c.phone), c.facebook && `<a href="${esc(c.facebook)}" target="_blank" rel="noopener">Facebook</a>`].filter(Boolean).join(' · ') || '<span class="hint">No public contact</span>';
    return `<tr class="rem-${esc(r.state)}">
      <td><button type="button" class="row-open" data-open="${esc(r.id)}">${esc(r.name)}</button></td>
      <td><span class="status-pill rem-pill-${esc(r.state)}">${REMINDER_STATE[r.state]}</span>${r.ends ? ` <span class="num">${fmtDay(r.ends)}</span>` : ''}${r.active ? ` <span class="hint">· ${r.active} product${r.active > 1 ? 's' : ''}</span>` : ''}</td>
      <td>${contact}</td>
      <td>${r.state === 'active' ? '' : `<button type="button" class="btn btn-ghost btn-small" data-copy="${i}">Copy message</button>`}</td>
    </tr>`;
  }).join('') : '<tr><td colspan="4" class="empty-state">No published business yet.</td></tr>';
}
$('#reminder-list').addEventListener('click', async (e) => {
  const copy = e.target.closest('[data-copy]');
  if (copy) {
    const text = reminderMessage(state.reminders[Number(copy.dataset.copy)]);
    try { await navigator.clipboard.writeText(text); toast('Message copied. Paste it in Instagram or your email.'); }
    catch { window.prompt('Copy this message:', text); }
    return;
  }
  const open = e.target.closest('[data-open]');
  if (open) { switchTab('applications'); await openDetail(open.dataset.open); $('#showcase-sec') && $('#showcase-sec').scrollIntoView({ block: 'start' }); }
});
$('#showcase-days-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  state.settings = (await guard(() => A.saveSettings({ ...state.settings, showcaseDays: $('#showcase-days').value }))).settings;
  $('#showcase-days').value = state.settings.showcaseDays;
  toast(`Saved. New showcases last ${state.settings.showcaseDays} days.`);
});

/* ---------------- seasons: preview, compare, approve ---------------- */
const SZ = { season: null, pick: null, size: 'desk' };
const TH_ = () => window.TH || {};
const seasonLabel = (id) => (id ? (TH_().SEASONS[id] || {}).label || id : 'Classic look (no season)');
const WHY = { due: 'the season due, approved', kept: 'kept: the season due is not approved yet', override: 'your manual choice', none: 'no season approved yet' };
const walkUrl = (q = '') => `${root()}walk/?go=1${q}`;
const fmtLong = (d) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

async function loadSeasons() {
  const T = TH_();
  if (!T.SEASONS) { $('#season-status').textContent = 'The season designs did not load. Reload the page.'; return; }
  try { SZ.season = (await guard(() => A.season())).season; }
  catch (err) {
    if (err.status === 404 || err.status === 405) {
      $('#season-status').innerHTML = '<strong>The API needs updating</strong> before seasons can be approved: paste the new <code>worker/dist/worker.js</code> in Cloudflare (Worker → Edit code → Deploy). Previews below already work.';
      SZ.season = { approved: {}, override: null, offline: true };
    } else return;
  }
  if (!SZ.pick) SZ.pick = T.resolveSeason(SZ.season).due;
  renderSeasons();
}
function renderSeasons() {
  const T = TH_(), st = SZ.season, today = T.seasonToday();
  const now = T.resolveSeason(st, today);
  $('#season-status').innerHTML = `<p><strong>Today in California:</strong> ${esc(fmtLong(today))} · season due: <strong>${esc(seasonLabel(now.due))}</strong></p>
    <p><strong>On the street now:</strong> ${esc(seasonLabel(now.id))} <span class="hint">(${esc(WHY[now.why])})</span></p>`
    + (st.offline ? '<p class="season-warn"><strong>The API needs updating</strong> before seasons can be approved: paste the new <code>worker/dist/worker.js</code> in Cloudflare (Worker → Edit code → Deploy). Previews already work.</p>' : '');
  $('#season-cards').innerHTML = T.SEASON_IDS.map((id) => {
    const t = T.SEASONS[id];
    const rec = st.approved[id];
    const ok = rec && rec === t.version;
    const badge = ok ? '<span class="sc-badge sc-ok">Approved</span>' : rec ? '<span class="sc-badge sc-changed">Changed since approval</span>' : '<span class="sc-badge">Not approved</span>';
    const live = now.id === id ? '<span class="sc-badge sc-live">On the street</span>' : '';
    return `<article class="season-card${SZ.pick === id ? ' is-picked' : ''}" data-id="${id}">
      <h3>${esc(t.label)}</h3><p class="hint">${esc(t.months)}</p>
      <p class="sc-badges">${badge}${live}</p>
      <div class="sc-actions">
        <button type="button" class="btn btn-ghost btn-small" data-act="preview">${SZ.pick === id ? 'Showing' : 'Preview'}</button>
        ${ok ? '<button type="button" class="link-button" data-act="withdraw">Withdraw approval</button>' : `<button type="button" class="btn btn-small" data-act="approve"${st.offline ? ' disabled' : ''}>Approve this design</button>`}
      </div></article>`;
  }).join('');
  // manual choice: follow the calendar, classic, or an approved theme
  const choices = [['', 'Follow the calendar (recommended)'], ['classic', 'Classic look (no season)'], ...T.SEASON_IDS.filter((id) => T.seasonApproved(st, id)).map((id) => [id, `Hold: ${seasonLabel(id)}`])];
  $('#season-override').innerHTML = choices.map(([v, l]) => opt(v, l, st.override || '')).join('');
  $('#season-override').disabled = Boolean(st.offline);
  const prev = st.previous;
  $('#season-restore').disabled = !prev || Boolean(st.offline);
  $('#season-prev-text').textContent = prev
    ? `Before your last change, the street showed: ${seasonLabel(T.resolveSeason(prev, today).id)} (approved: ${T.SEASON_IDS.filter((id) => T.seasonApproved(prev, id)).map(seasonLabel).join(', ') || 'none'}${prev.override ? `; manual choice: ${seasonLabel(prev.override === 'classic' ? null : prev.override)}` : ''}).`
    : 'Nothing to go back to yet.';
  // the next season starts over a year
  const rows = [];
  const y = Number(today.slice(0, 4));
  const starts = [];
  for (const yy of [y, y + 1]) ['01-01', '04-01', '07-01', '10-01', '12-01'].forEach((md) => starts.push(`${yy}-${md}`));
  starts.filter((d) => d > today).slice(0, 5).forEach((d) => {
    const r = T.resolveSeason(st, d);
    rows.push(`<tr><td>${esc(fmtLong(d))}</td><td>${esc(seasonLabel(r.due))}</td><td>${esc(seasonLabel(r.id))}${r.why === 'kept' ? ' <span class="hint">(kept: not approved yet)</span>' : r.why === 'override' ? ' <span class="hint">(manual choice)</span>' : ''}</td></tr>`);
  });
  $('#season-timeline').innerHTML = rows.join('');
  renderSeasonPreview();
}
function renderSeasonPreview() {
  const pv = $('#season-preview');
  pv.dataset.size = SZ.size;
  const theme = $('#sp-theme iframe'), live = $('#sp-live iframe');
  const want = walkUrl('&season=' + SZ.pick);
  if (theme.dataset.src !== want) { theme.dataset.src = want; theme.src = want; }
  $('#sp-theme-cap').textContent = `Preview: ${seasonLabel(SZ.pick)}`;
  const cmp = $('#season-compare').checked;
  $('#sp-live').hidden = !cmp;
  pv.classList.toggle('is-compare', cmp);
  if (cmp && live.dataset.src !== walkUrl()) { live.dataset.src = walkUrl(); live.src = walkUrl(); }
  fitSeasonFrames();
}
// the street drawn at its real size (a computer or a phone screen), scaled down to fit
function fitSeasonFrames() {
  const [W, H] = SZ.size === 'phone' ? [390, 760] : [1440, 860];
  $$('.sp-frame').forEach((f) => {
    const ifr = $('iframe', f);
    if (!f.clientWidth) return;
    const k = f.clientWidth / W;
    if (ifr.width !== String(W) || ifr.height !== String(H)) { ifr.width = String(W); ifr.height = String(H); ifr.style.width = W + 'px'; ifr.style.height = H + 'px'; }
    ifr.style.transform = `scale(${k})`;
  });
}
if (window.ResizeObserver) { const ro = new ResizeObserver(fitSeasonFrames); $$('.sp-frame').forEach((f) => ro.observe(f)); }
else window.addEventListener('resize', fitSeasonFrames);
async function saveSeason(next, msg) {
  try { SZ.season = (await guard(() => A.saveSeason(next))).season; toast(msg); renderSeasons(); } catch (err) { /* toast shown */ }
}
$('#season-cards').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const id = btn.closest('.season-card').dataset.id, T = TH_(), st = SZ.season;
  if (btn.dataset.act === 'preview') { SZ.pick = id; renderSeasons(); $('#season-preview').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (btn.dataset.act === 'approve') {
    if (!confirm(`Approve the ${seasonLabel(id)} design? It will show on the live street during ${T.SEASONS[id].months.toLowerCase()} (or now, if it is due).`)) return;
    saveSeason({ approved: { ...st.approved, [id]: T.SEASONS[id].version }, override: st.override }, `${seasonLabel(id)} approved.`);
  }
  if (btn.dataset.act === 'withdraw') {
    const approved = { ...st.approved }; delete approved[id];
    saveSeason({ approved, override: st.override === id ? null : st.override }, `Approval withdrawn for ${seasonLabel(id)}.`);
  }
});
$$('.season-seg button').forEach((b) => b.addEventListener('click', () => {
  SZ.size = b.dataset.size;
  $$('.season-seg button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  renderSeasonPreview();
}));
$('#season-compare').addEventListener('change', renderSeasonPreview);
$('#season-override-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('#season-override').value || null;
  saveSeason({ approved: SZ.season.approved, override: v }, v ? `The street now holds: ${seasonLabel(v === 'classic' ? null : v)}.` : 'The street follows the calendar.');
});
$('#season-restore').addEventListener('click', async () => {
  if (!confirm('Go back to the settings before your last change?')) return;
  try { SZ.season = (await guard(() => A.restoreSeason())).season; toast('Previous design restored.'); renderSeasons(); } catch (err) { /* toast shown */ }
});
