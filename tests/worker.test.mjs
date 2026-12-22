import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { cleanUrl, socialUrl, text } from '../worker/src/index.js';
import { fakeEnv } from './helpers/fake-env.mjs';

const ORIGIN = 'https://frontstreetmakers.com';
const API = 'https://api.frontstreetmakers.com';

function call(env, method, path, { body, token, form, headers = {} } = {}) {
  const h = new Headers({ origin: ORIGIN, ...headers });
  if (token) h.set('authorization', `Bearer ${token}`);
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { payload = JSON.stringify(body); h.set('content-type', 'application/json'); }
  return worker.fetch(new Request(API + path, { method, headers: h, body: payload }), env);
}
async function jsonOf(res) { return res.json(); }

function applicationForm(over = {}) {
  const f = new FormData();
  const fields = {
    category: 'home', name: 'Valley Sourdough', kind: 'baked', type_label: 'Home bakery · Cottage Food',
    summary: 'Naturally leavened loaves baked in a home kitchen.', description: 'Weekend bakes.',
    city: 'Temecula', area: 'Temecula · porch pickup', website: 'valleysourdough.example.com', instagram: '@valleysourdough',
    first_name: 'Alexandra', public_email: 'hello@valleysourdough.example',
    license_status: 'ready', wants_help: 'no', independent_ok: 'on', agree: 'on', started_at: String(Date.now() - 60000), ...over
  };
  for (const [k, v] of Object.entries(fields)) if (v !== null) f.append(k, v);
  return f;
}
async function login(env) {
  const res = await call(env, 'POST', '/api/admin/login', { body: { password: env.ADMIN_PASSWORD } });
  assert.equal(res.status, 200);
  return (await jsonOf(res)).token;
}

test('input helpers normalize links and strip control characters', () => {
  assert.equal(cleanUrl('example.com/shop'), 'https://example.com/shop');
  assert.equal(cleanUrl('javascript:alert(1)'), '');
  assert.equal(socialUrl('@maker', 'instagram.com'), 'https://www.instagram.com/maker');
  assert.equal(socialUrl('https://evil.com/x', 'instagram.com'), '');
  assert.equal(socialUrl('maker', 'tiktok.com'), 'https://www.tiktok.com/@maker');
  assert.equal(text('a\u0000b  ', 10), 'ab');
});

test('application: valid submission is stored privately and not published', async () => {
  const env = fakeEnv();
  const photo = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])], 'loaf.jpg', { type: 'image/jpeg' });
  const form = applicationForm({ photo_rights: 'on' });
  form.append('photos', photo);
  const res = await call(env, 'POST', '/api/applications', { form });
  assert.equal(res.status, 201);
  assert.equal(res.headers.get('access-control-allow-origin'), ORIGIN);
  const out = await jsonOf(res);
  assert.equal(out.status, 'new');
  assert.equal(env.PHOTOS.store.size, 1);

  const market = await jsonOf(await call(env, 'GET', '/api/market'));
  assert.equal(market.businesses.length, 0, 'not public before approval');
});

test('application: licensing answers set the initial status', async () => {
  const env = fakeEnv();
  const a = await jsonOf(await call(env, 'POST', '/api/applications', { form: applicationForm({ license_status: 'unsure', wants_help: 'yes', name: 'Valley Sourdough A' }) }));
  assert.equal(a.status, 'assistance');
  assert.equal(a.needsGuidance, true);
  const b = await jsonOf(await call(env, 'POST', '/api/applications', { form: applicationForm({ license_status: 'not_started', wants_help: 'no', name: 'Valley Sourdough B' }) }));
  assert.equal(b.status, 'clarifying');
});

test('application: at least one public contact is required', async () => {
  const env = fakeEnv();
  const res = await call(env, 'POST', '/api/applications', { form: applicationForm({ public_email: null, website: null, instagram: null }) });
  assert.equal(res.status, 422);
  assert.ok((await jsonOf(res)).fields.public_email);
});

test('application: missing answers return field errors', async () => {
  const env = fakeEnv();
  const res = await call(env, 'POST', '/api/applications', { form: applicationForm({ name: '', independent_ok: null, license_status: 'maybe' }) });
  assert.equal(res.status, 422);
  const out = await jsonOf(res);
  assert.ok(out.fields.name && out.fields.independent_ok && out.fields.license_status);
});

test('application: honeypot and too-fast submissions are rejected', async () => {
  const env = fakeEnv();
  assert.equal((await call(env, 'POST', '/api/applications', { form: applicationForm({ company_website: 'spam' }) })).status, 400);
  assert.equal((await call(env, 'POST', '/api/applications', { form: applicationForm({ started_at: String(Date.now()) }) })).status, 400);
});

test('application: non-image uploads are refused', async () => {
  const env = fakeEnv();
  const form = applicationForm({ photo_rights: 'on' });
  form.append('photos', new File(['<svg/>'], 'x.svg', { type: 'image/svg+xml' }));
  assert.equal((await call(env, 'POST', '/api/applications', { form })).status, 400);
});

test('admin: wrong password refused, admin routes need a session', async () => {
  const env = fakeEnv();
  assert.equal((await call(env, 'POST', '/api/admin/login', { body: { password: 'nope' } })).status, 401);
  assert.equal((await call(env, 'GET', '/api/admin/businesses')).status, 401);
  assert.equal((await call(env, 'GET', '/api/admin/businesses', { token: 'forged.token' })).status, 401);
});

test('admin approves → business appears publicly without private fields', async () => {
  const env = fakeEnv();
  const form = applicationForm({ photo_rights: 'on' });
  form.append('photos', new File([new Uint8Array([1, 2, 3])], 'p.jpg', { type: 'image/jpeg' }));
  await call(env, 'POST', '/api/applications', { form });
  const token = await login(env);

  const list = await jsonOf(await call(env, 'GET', '/api/admin/businesses', { token }));
  assert.equal(list.counts.new, 1);
  const id = list.businesses[0].id;
  const detail = await jsonOf(await call(env, 'GET', `/api/admin/businesses/${id}`, { token }));
  assert.equal(detail.business.first_name, 'Alexandra');
  for (const gone of ['owner_name', 'contact_email', 'contact_phone', 'zip']) assert.ok(!(gone in detail.business), `${gone} is not collected`);

  // photo of an unapproved business is private
  const photoPath = new URL(detail.photos[0].url).pathname;
  assert.equal((await call(env, 'GET', photoPath)).status, 401);

  const upd = await call(env, 'PATCH', `/api/admin/businesses/${id}`, { token, body: { status: 'approved', notes: 'Checked CFO registration.', stall: { roof: 'gable', colors: ['#112233', '#445566', '#778899'] } } });
  assert.equal(upd.status, 200);

  const market = await jsonOf(await call(env, 'GET', '/api/market?date=2026-11-24'));
  assert.equal(market.businesses.length, 1);
  const pub = market.businesses[0];
  assert.equal(pub.name, 'Valley Sourdough');
  assert.equal(pub.links.instagram, 'https://www.instagram.com/valleysourdough');
  assert.equal(pub.stall.roof, 'gable');
  assert.ok(pub.publishedAt);
  assert.deepEqual(market.featured, [pub.id]);
  const leaked = JSON.stringify(market);
  for (const secret of ['Alexandra', 'Checked CFO', 'license', 'wants_help']) {
    assert.ok(!leaked.includes(secret), `public payload must not include ${secret}`);
  }
  assert.equal((await call(env, 'GET', photoPath)).status, 200, 'photo becomes public once approved');

  const one = await call(env, 'GET', `/api/businesses/${pub.slug}`);
  assert.equal(one.status, 200);

  const detail2 = await jsonOf(await call(env, 'GET', `/api/admin/businesses/${id}`, { token }));
  assert.ok(detail2.history.some((h) => h.action === 'status' && h.detail.includes('approved')));
});

test('admin: declined or deleted businesses disappear from public endpoints', async () => {
  const env = fakeEnv();
  await call(env, 'POST', '/api/applications', { form: applicationForm() });
  const token = await login(env);
  const id = (await jsonOf(await call(env, 'GET', '/api/admin/businesses', { token }))).businesses[0].id;
  await call(env, 'PATCH', `/api/admin/businesses/${id}`, { token, body: { status: 'approved' } });
  await call(env, 'PATCH', `/api/admin/businesses/${id}`, { token, body: { status: 'declined' } });
  assert.equal((await jsonOf(await call(env, 'GET', '/api/market'))).businesses.length, 0);
  assert.equal((await call(env, 'DELETE', `/api/admin/businesses/${id}`, { token })).status, 200);
  assert.equal((await jsonOf(await call(env, 'GET', '/api/admin/businesses', { token }))).businesses.length, 0);
});

test('admin: rotation settings are saved and previewed', async () => {
  const env = fakeEnv();
  const token = await login(env);
  const put = await jsonOf(await call(env, 'PUT', '/api/admin/settings', { token, body: { count: 6, newDays: 7, newMax: 2, seed: 'x' } }));
  assert.equal(put.settings.count, 6);
  const prev = await jsonOf(await call(env, 'GET', '/api/admin/rotation?days=3', { token }));
  assert.equal(prev.days.length, 3);
});

test('community stories are moderated before they appear', async () => {
  const env = fakeEnv();
  const res = await call(env, 'POST', '/api/stories', { body: { author: 'Sam', contact: '@samsbakes', title: 'How I started', body: 'x'.repeat(120), started_at: Date.now() - 10000 } });
  assert.equal(res.status, 201);
  assert.equal((await jsonOf(await call(env, 'GET', '/api/stories'))).stories.length, 0);
  const token = await login(env);
  const id = (await jsonOf(await call(env, 'GET', '/api/admin/stories', { token }))).stories[0].id;
  await call(env, 'PATCH', `/api/admin/stories/${id}`, { token, body: { status: 'published' } });
  const pub = (await jsonOf(await call(env, 'GET', '/api/stories'))).stories;
  assert.equal(pub.length, 1);
  assert.equal(pub[0].contact, undefined, 'contact stays private');
});

test('CORS: unknown origins get no CORS headers', async () => {
  const env = fakeEnv();
  const res = await worker.fetch(new Request(API + '/api/health', { headers: { origin: 'https://evil.example' } }), env);
  assert.equal(res.headers.get('access-control-allow-origin'), null);
});

test('admin test email: explains what is missing, then sends through Resend', async () => {
  const env = fakeEnv();
  const token = await login(env);
  let r = await jsonOf(await call(env, 'POST', '/api/admin/test-email', { token }));
  assert.equal(r.ok, false);
  assert.match(r.error, /RESEND_API_KEY/);
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { sent.push({ url: String(url), body: JSON.parse(init.body) }); return new Response('{"id":"x"}', { status: 200 }); };
  try {
    Object.assign(env, { RESEND_API_KEY: 're_test', NOTIFY_EMAIL: ' hello@frontstreetmakers.com ', FROM_EMAIL: 'Front Street Makers <notifications@frontstreetmakers.com>' });
    r = await jsonOf(await call(env, 'POST', '/api/admin/test-email', { token }));
    assert.equal(r.ok, true);
    assert.equal(sent[0].url, 'https://api.resend.com/emails');
    assert.deepEqual(sent[0].body.to, ['hello@frontstreetmakers.com'], 'stray spaces are trimmed');
    globalThis.fetch = async () => new Response('{"message":"domain not verified"}', { status: 403 });
    r = await jsonOf(await call(env, 'POST', '/api/admin/test-email', { token }));
    assert.equal(r.ok, false);
    assert.match(r.error, /403.*domain not verified/);
  } finally { globalThis.fetch = realFetch; }
  const anon = await call(env, 'POST', '/api/admin/test-email');
  assert.equal(anon.status, 401);
});

test('product showcase: add up to 4, public on the street, renew, reminders and the daily email', async () => {
  const { dailyShowcaseEmail } = await import('../worker/src/index.js');
  const { todayInTemecula, addDays } = await import('../src/assets/js/app/rotation.js');
  const env = fakeEnv();
  const token = await login(env);
  const created = await jsonOf(await call(env, 'POST', '/api/applications', { form: applicationForm() }));
  assert.equal(created.ok, true);
  const list = await jsonOf(await call(env, 'GET', '/api/admin/businesses', { token }));
  const id = list.businesses[0].id;
  await call(env, 'PATCH', `/api/admin/businesses/${id}`, { token, body: { status: 'approved' } });
  const jpg = () => new File([new Uint8Array([255, 216, 255, 224, 1, 2, 3])], 'p.jpg', { type: 'image/jpeg' });
  const add = (name, price = '') => { const f = new FormData(); f.append('name', name); f.append('price', price); f.append('photo', jpg()); f.append('thumb', jpg()); return call(env, 'POST', `/api/admin/businesses/${id}/showcase`, { token, form: f }); };

  let r = await add('Rye loaf', '$9');
  assert.equal(r.status, 201);
  const { ends } = await jsonOf(r);
  const today = todayInTemecula();
  assert.equal(ends, addDays(today, 27), 'four weeks by default');
  for (const n of ['Focaccia', 'Babka', 'Bagels']) assert.equal((await add(n)).status, 201);
  r = await add('One too many');
  assert.equal(r.status, 422, 'no more than four at a time');
  const bad = new FormData(); bad.append('name', 'x');
  assert.equal((await call(env, 'POST', `/api/admin/businesses/${id}/showcase`, { token, form: bad })).status, 422);
  assert.equal((await call(env, 'POST', `/api/admin/businesses/${id}/showcase`, { form: bad })).status, 401, 'admin only');

  const market = await jsonOf(await call(env, 'GET', '/api/market'));
  const pub = market.businesses.find((b) => b.id === id);
  assert.equal(pub.showcase.length, 4);
  assert.deepEqual(Object.keys(pub.showcase[0]).sort(), ['ends', 'name', 'price', 'thumb', 'url']);
  assert.equal(pub.showcase[0].name, 'Rye loaf');
  const thumbPath = new URL(pub.showcase[0].thumb).pathname;
  assert.equal((await call(env, 'GET', thumbPath)).status, 200, 'product photos are public once the business is approved');

  // reminders: nothing due yet; five days before the end it is due and the email goes out once
  let rem = (await jsonOf(await call(env, 'GET', '/api/admin/reminders', { token }))).reminders;
  assert.equal(rem.find((x) => x.id === id).state, 'active');
  env.DB.raw.prepare('UPDATE showcase SET ends = ?').run(addDays(today, 5));
  rem = (await jsonOf(await call(env, 'GET', '/api/admin/reminders', { token }))).reminders;
  assert.equal(rem.find((x) => x.id === id).state, 'ending');
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { sent.push(JSON.parse(init.body)); return new Response('{}', { status: 200 }); };
  try {
    Object.assign(env, { RESEND_API_KEY: 're_x', NOTIFY_EMAIL: 'hello@frontstreetmakers.com' });
    assert.equal((await dailyShowcaseEmail(env, today)).sent, true);
    assert.match(sent[0].subject, /1 showcase to renew/);
    assert.match(sent[0].text, /Valley Sourdough/);
    assert.equal((await dailyShowcaseEmail(env, addDays(today, 1))).sent, false, 'not repeated the next morning');
    assert.equal((await dailyShowcaseEmail(env, addDays(today, 6))).sent, true, 'and once more the day after it ended');
  } finally { globalThis.fetch = realFetch; }

  // renew keeps them for another full period; once ended they disappear from the street
  const renewed = await jsonOf(await call(env, 'POST', `/api/admin/businesses/${id}/showcase/renew`, { token }));
  assert.equal(renewed.ends, addDays(today, 27));
  env.DB.raw.prepare('UPDATE showcase SET ends = ?').run(addDays(today, -1));
  const later = await jsonOf(await call(env, 'GET', '/api/market'));
  assert.equal(later.businesses.find((b) => b.id === id).showcase.length, 0, 'ended products are no longer shown');
  rem = (await jsonOf(await call(env, 'GET', '/api/admin/reminders', { token }))).reminders;
  assert.equal(rem.find((x) => x.id === id).state, 'ended');
  // removing a product deletes its photos
  const detail = await jsonOf(await call(env, 'GET', `/api/admin/businesses/${id}`, { token }));
  const before = env.PHOTOS.store.size;
  await call(env, 'DELETE', `/api/admin/businesses/${id}/showcase/${detail.showcase[0].id}`, { token });
  assert.equal(env.PHOTOS.store.size, before - 2);
});

test('social handles with dots are kept; links to other sites are refused with a message', () => {
  assert.equal(socialUrl('@buckle.and.brew', 'instagram.com'), 'https://www.instagram.com/buckle.and.brew');
  assert.equal(socialUrl('wild.bloom_baking', 'instagram.com'), 'https://www.instagram.com/wild.bloom_baking');
  assert.equal(socialUrl('instagram.com/rad.mags', 'instagram.com'), 'https://instagram.com/rad.mags');
  assert.equal(socialUrl('https://www.instagram.com/meringue.suisse/?igsh=abc', 'instagram.com'), 'https://www.instagram.com/meringue.suisse/?igsh=abc');
  assert.equal(socialUrl('https://evil.example/x', 'instagram.com'), '');
});

test('admin: an invalid social link is reported, not silently erased', async () => {
  const env = fakeEnv();
  const token = await login(env);
  await call(env, 'POST', '/api/applications', { form: applicationForm() });
  const id = (await jsonOf(await call(env, 'GET', '/api/admin/businesses', { token }))).businesses[0].id;
  let r = await call(env, 'PATCH', `/api/admin/businesses/${id}`, { token, body: { instagram: '@valley.sourdough' } });
  assert.equal(r.status, 200);
  assert.equal((await jsonOf(await call(env, 'GET', `/api/admin/businesses/${id}`, { token }))).business.instagram, 'https://www.instagram.com/valley.sourdough');
  r = await call(env, 'PATCH', `/api/admin/businesses/${id}`, { token, body: { instagram: 'https://example.com/me' } });
  assert.equal(r.status, 422);
  assert.match((await jsonOf(r)).fields.instagram, /Instagram handle/);
});

test('chalet addresses: clean slugs, a duplicate application gives way, and the one-time tidy', async () => {
  const { slugify } = await import('../src/assets/js/app/catalog.js');
  assert.equal(slugify("Sydney's Banners"), 'sydneys-banners');
  assert.equal(slugify('Prep + Plate'), 'prep-plate');

  const env = fakeEnv();
  const token = await login(env);
  // the same maker applies twice: the second one gets "-2" while the first holds the address
  await call(env, 'POST', '/api/applications', { form: applicationForm({ name: 'Rad Mags' }) });
  await call(env, 'POST', '/api/applications', { form: applicationForm({ name: 'Rad Mags', instagram: '@rad_mags' }) });
  const list = (await jsonOf(await call(env, 'GET', '/api/admin/businesses', { token }))).businesses;
  const second = list.find((b) => b.slug === 'rad-mags-2');
  const first = list.find((b) => b.slug === 'rad-mags');
  assert.ok(first && second);
  // publishing the second one gives it the clean address; the unpublished duplicate moves aside
  await call(env, 'PATCH', `/api/admin/businesses/${second.id}`, { token, body: { status: 'approved' } });
  const pub = await jsonOf(await call(env, 'GET', '/api/businesses/rad-mags'));
  assert.equal(pub.business.name, 'Rad Mags');
  const dup = await jsonOf(await call(env, 'GET', `/api/admin/businesses/${first.id}`, { token }));
  assert.match(dup.business.slug, /^rad-mags-[0-9a-f]{6}$/);

  // a business published before this change keeps "-2" until the tidy
  await call(env, 'POST', '/api/applications', { form: applicationForm({ name: "Sydney's Banners" }) });
  const syd = (await jsonOf(await call(env, 'GET', '/api/admin/businesses', { token }))).businesses.find((b) => b.name === "Sydney's Banners");
  await call(env, 'PATCH', `/api/admin/businesses/${syd.id}`, { token, body: { status: 'approved' } });
  env.DB.raw.prepare('UPDATE businesses SET slug = ? WHERE id = ?').run('sydney-s-banners-2', syd.id);
  assert.equal((await call(env, 'POST', '/api/admin/tidy-slugs')).status, 401, 'admin only');
  const tidy = await jsonOf(await call(env, 'POST', '/api/admin/tidy-slugs', { token }));
  assert.deepEqual(tidy.changed, [{ name: "Sydney's Banners", from: 'sydney-s-banners-2', to: 'sydneys-banners' }]);
  assert.equal((await call(env, 'GET', '/api/businesses/sydneys-banners')).status, 200);
  assert.deepEqual((await jsonOf(await call(env, 'POST', '/api/admin/tidy-slugs', { token }))).changed, [], 'nothing left to tidy');
});

test('seasons: nothing seasonal is public until approved; approve, hold, go back', async () => {
  const env = fakeEnv();
  const token = await login(env);
  let m = await jsonOf(await call(env, 'GET', '/api/market'));
  assert.deepEqual(m.season.approved, {});
  assert.equal(m.season.override, null);
  assert.equal((await call(env, 'PUT', '/api/admin/season', { body: { approved: { christmas: 'abc' } } })).status, 401);
  let r = await jsonOf(await call(env, 'PUT', '/api/admin/season', { token, body: { approved: { christmas: 'abc1', bogus: 'x', fresh: 'BAD VERSION!' }, override: 'nope' } }));
  assert.deepEqual(r.season.approved, { christmas: 'abc1' });
  assert.equal(r.season.override, null);
  r = await jsonOf(await call(env, 'PUT', '/api/admin/season', { token, body: { approved: { christmas: 'abc1' }, override: 'classic' } }));
  assert.equal(r.season.override, 'classic');
  assert.equal(r.season.previous.override, null);
  m = await jsonOf(await call(env, 'GET', '/api/market'));
  assert.equal(m.season.override, 'classic');
  assert.equal(m.season.previous, undefined, 'the public market never sees the previous state');
  r = await jsonOf(await call(env, 'PUT', '/api/admin/season', { token, body: { restore: true } }));
  assert.equal(r.season.override, null);
  assert.deepEqual(r.season.approved, { christmas: 'abc1' });
});
