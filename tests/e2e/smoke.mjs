// End-to-end smoke test (demo mode): every page loads without errors, the
// street mounts, the directory filters, and an application goes all the way
// from the form through the admin dashboard to the public directory.
// Run: npm run test:e2e   (screenshots go to test-results/ when SHOTS=1)
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { serve } from '../../tools/serve.mjs';

// Playwright comes from devDependencies (CI) or a global install (local machines).
let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = createRequire(import.meta.url)('playwright')); }

const server = await serve(0);
const base = `http://localhost:${server.address().port}`;
const shots = process.env.SHOTS === '1';
if (shots) mkdirSync('test-results', { recursive: true });
const browser = await chromium.launch();
let failures = 0;

async function check(name, fn) {
  try { await fn(); console.log(`ok - ${name}`); }
  catch (err) { failures++; console.log(`not ok - ${name}\n  ${err.message.split('\n').join('\n  ')}`); }
}
async function newPage(viewport = { width: 1280, height: 860 }) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)/.test(m.text())) page.errors.push(m.text()); });
  return page;
}
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

const PAGES = ['', 'marketplace/', 'community/', 'startup-corner/', 'get-listed/', 'about/', 'privacy/', 'terms/', 'admin/', 'chalet/?b=demo-sourdough', 'chalet/demo-sourdough/'];
for (const path of PAGES) {
  await check(`page loads cleanly: /${path}`, async () => {
    const page = await newPage();
    await page.goto(`${base}/${path}`);
    await page.waitForTimeout(500);
    assert.deepEqual(page.errors, []);
    assert.ok(await page.locator('h1').first().isVisible() || path === 'admin/');
    if (shots) await page.screenshot({ path: `test-results/${path.replace(/[/?=]/g, '_') || 'home'}.png`, fullPage: true });
    await page.context().close();
  });
}

await check('SEO: pre-built business pages, directory and sitemap', async () => {
  const page = await newPage();
  const res = await page.goto(`${base}/chalet/demo-sourdough/`);
  assert.equal(res.status(), 200);
  const html = await res.text();
  assert.match(html, /<h1 id="biz-title">Sample Sourdough Co\.<\/h1>/, 'profile is in the HTML, not only added by script');
  assert.match(html, /<link rel="canonical" href="https:\/\/frontstreetmakers\.com\/chalet\/demo-sourdough\/">/);
  assert.match(html, /<meta name="robots" content="noindex/, 'demo pages are never indexed');
  const dir = await (await page.goto(`${base}/marketplace/`)).text();
  assert.match(dir, /href="\.\.\/chalet\/demo-sourdough\/"/, 'directory is pre-rendered with links');
  const sitemap = await (await page.goto(`${base}/sitemap.xml`)).text();
  assert.match(sitemap, /frontstreetmakers\.com\/startup-corner\//);
  assert.ok(!sitemap.includes('demo-sourdough'), 'demo businesses stay out of the sitemap');
  assert.deepEqual(page.errors, []);
  await page.goto(`${base}/chalet/not-yet-built/`); // a 404 on purpose
  assert.equal(await page.isVisible('#not-found'), false, 'unknown chalet paths are handled by the page script');
  // the first addresses forward to the chalet pages
  await page.goto(`${base}/business/demo-sourdough/`);
  await page.waitForURL(/\/chalet\/demo-sourdough\/$/);
  await page.context().close();
});

await check('phones: no sideways page scroll on any page', async () => {
  const page = await newPage({ width: 390, height: 844 });
  for (const path of PAGES) {
    await page.goto(`${base}/${path}`);
    await page.waitForTimeout(300);
    assert.equal(await noOverflow(page), 0, `/${path} scrolls sideways`);
  }
  await page.context().close();
});

await check('home: street shows today\'s stalls and open stalls', async () => {
  const page = await newPage();
  await page.goto(`${base}/`);
  await page.waitForSelector('.stall');
  assert.equal(await page.locator('.stall').count(), 20, 'two rows of ten chalets');
  const open = await page.locator('.stall--open').count();
  assert.ok(open >= 1, 'at least one open chalet');
  assert.equal(await page.locator('#stall-list .biz-card').count(), 20 - open);
  assert.ok(await page.isVisible('#entrance'), 'the visit starts at the arch');
  await page.locator('#entrance').click({ position: { x: 30, y: 60 } }); // a house behind the arch walks in too
  await page.waitForURL(/\/walk\/$/);
  await page.waitForSelector('.walk-chalet');
  await page.goBack(); // back at the arch
  await page.waitForSelector('#entrance:not(.entering)');
  await page.locator('.stall:not(.stall--open)').first().dispatchEvent('click'); // the arch stands in front of the street
  await page.waitForSelector('#profile[open]');
  assert.ok((await page.textContent('#profile-title')).length > 2);
  assert.match(page.url(), /\/chalet\/[a-z0-9-]+\/$/, 'an open chalet has its own address');
  assert.match(await page.title(), /· Front Street Makers$/);
  await page.click('#profile-next');
  assert.match(page.url(), /\/chalet\/[a-z0-9-]+\/$/, 'the address follows the next chalet');
  await page.goBack(); // the phone's back button closes the chalet
  await page.waitForFunction(() => !document.getElementById('profile').open);
  assert.equal(new URL(page.url()).pathname, '/');
  await page.locator('.stall:not(.stall--open)').first().dispatchEvent('click'); // the arch stands in front of the street
  await page.waitForSelector('#profile[open]');
  await page.click('#profile-close');
  await page.waitForFunction(() => location.pathname === '/');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

await check('chalet page: a shared address opens the chalet on the street', async () => {
  const page = await newPage({ width: 390, height: 844 });
  await page.goto(`${base}/chalet/demo-sourdough/`);
  await page.waitForSelector('#profile[open].inside');
  assert.equal(await page.textContent('#profile-title'), 'Sample Sourdough Co.');
  assert.ok(await page.locator('.walk-chalet').count() > 0, 'Front Street is behind the chalet');
  assert.ok(await page.isHidden('#walk-arch'), 'no arch: the visitor stands at the chalet');
  if (shots) await page.screenshot({ path: 'test-results/chalet-page.png' });
  await page.click('#profile-close');
  await page.waitForFunction(() => !document.getElementById('profile').open);
  assert.match(page.url(), /\/chalet\/demo-sourdough\/$/, 'the shared address stays');
  assert.match(await page.textContent('.walk-card .wc-name'), /Sample Sourdough Co\./, 'standing in front of it');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

await check('marketplace: search and filters narrow the directory', async () => {
  const page = await newPage();
  await page.goto(`${base}/marketplace/`);
  await page.waitForSelector('#directory-results .biz-card');
  const all = await page.locator('#directory-results .biz-card').count();
  assert.equal(all, 10);
  await page.fill('#f-q', 'candle');
  assert.equal(await page.locator('#directory-results .biz-card').count(), 1);
  await page.fill('#f-q', '');
  await page.check('input[name="cat"][value="micro"]', { force: true });
  const micro = await page.locator('#directory-results .biz-card').count();
  assert.ok(micro > 0 && micro < all);
  assert.match(page.url(), /cat=micro/);
  await page.context().close();
});

await check('apply → review → approve → listed', async () => {
  const page = await newPage();
  await page.goto(`${base}/get-listed/`);
  await page.check('input[name="category"][value="home"]', { force: true });
  await page.fill('#name', 'Sample Test Pies');
  await page.selectOption('#kind', 'baked');
  await page.fill('#summary', 'Seasonal fruit pies baked in a home kitchen for weekend pickup.');
  await page.selectOption('#city', 'Other');
  await page.waitForSelector('#city_other:visible');
  await page.fill('#city_other', 'Fallbrook');
  await page.fill('#area', 'Fallbrook · porch pickup');
  await page.fill('#instagram', '@testpies');
  await page.setInputFiles('#photos', 'src/assets/img/sponsors/meringuesuisse-balloon.jpg');
  await page.waitForSelector('#photo-previews li');
  await page.check('input[name="photo_rights"]');
  await page.check('input[name="license_status"][value="unsure"]', { force: true });
  await page.waitForSelector('#license-guidance:not([hidden])');
  await page.check('input[name="wants_help"][value="yes"]', { force: true });
  await page.fill('#first_name', 'Pat');
  await page.check('input[name="independent_ok"]');
  await page.check('input[name="agree"]');
  await page.click('#apply-submit');
  await page.waitForSelector('#apply-done:not([hidden])');
  assert.match(await page.textContent('#apply-done'), /licensing is not settled/);
  if (shots) await page.screenshot({ path: 'test-results/apply-done.png', fullPage: true });

  await page.goto(`${base}/admin/`);
  await page.fill('#login-password', 'demo');
  await page.click('#login-form button[type="submit"]');
  await page.waitForSelector('#app-list tr[data-id]');
  await page.click('#status-filters button[data-status="assistance"]');
  await page.click('text=Sample Test Pies');
  await page.waitForSelector('#detail-form');
  assert.match(await page.textContent('#detail'), /First name\s*Pat/);
  assert.match(await page.textContent('#detail'), /not sure/i);
  await page.selectOption('#d-status', 'approved');
  await page.fill('#d-notes', 'Talked through Riverside County CFO registration.');
  await page.click('#detail-form button[type="submit"]');
  await page.waitForFunction(() => /published/.test(document.querySelector('#admin-toast').textContent));
  if (shots) await page.screenshot({ path: 'test-results/admin.png', fullPage: true });

  await page.click('.admin-tabs button[data-tab="rotation"]');
  await page.waitForSelector('#rotation-preview tr');
  assert.match(await page.textContent('#rotation-preview'), /Sample Test Pies/, 'new business gets a welcome spot');
  if (shots) await page.screenshot({ path: 'test-results/admin-rotation.png', fullPage: true });

  await page.goto(`${base}/marketplace/?q=pies`);
  await page.waitForSelector('#directory-results .biz-card');
  assert.match(await page.textContent('#directory-results'), /Sample Test Pies/);
  await page.goto(`${base}/business/?b=sample-test-pies`); // an old link forwards to chalet/?b=
  await page.waitForURL(/\/chalet\/\?b=sample-test-pies$/);
  await page.waitForSelector('#profile-title');
  assert.equal(await page.textContent('#profile-title'), 'Sample Test Pies');
  assert.match(await page.textContent('#business'), /Fallbrook/, 'the typed city is kept');
  await page.click('.photo-open');
  await page.waitForSelector('.lightbox[open] .lb-img');
  assert.equal(await page.textContent('.lb-count'), '1 of 1');
  await page.keyboard.press('Escape');
  assert.ok(!/\bPat\b|not sure/i.test(await page.textContent('#business')), 'first name and licensing answers never shown');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

await check('showcase: products added in the admin appear beside the chalet and on the profile', async () => {
  const page = await newPage();
  await page.goto(`${base}/admin/`);
  await page.fill('#login-password', 'demo');
  await page.click('#login-form button[type="submit"]');
  await page.waitForSelector('#app-list tr[data-id]');
  await page.click('text=Sample Sourdough Co.');
  await page.waitForSelector('#showcase-sec');
  for (const [name, price] of [['Country loaf', '$9'], ['Focaccia', '$7']]) {
    await page.fill('#sc_name', name);
    await page.fill('#sc_price', price);
    await page.setInputFiles('#sc_photo', 'src/assets/img/sponsors/meringuesuisse-balloon.jpg');
    await page.click('#sc-add');
    await page.waitForFunction((n) => document.querySelector('#showcase-sec').textContent.includes(n), name);
  }
  await page.click('.admin-tabs button[data-tab="reminders"]');
  await page.waitForSelector('#reminder-list tr');
  assert.match(await page.textContent('#reminder-list'), /Sample Sourdough Co\.[\s\S]*On show/);
  await page.goto(`${base}/`);
  await page.waitForSelector('.chalet-show');
  assert.match(await page.getAttribute('.stall:has(.chalet-show)', 'aria-label'), /Country loaf, \$9; Focaccia, \$7/);
  await page.locator('.stall:has(.chalet-show)').first().dispatchEvent('click'); // passers-by may stand in front of it
  await page.waitForSelector('#profile[open] .showcase');
  assert.match(await page.textContent('#profile .showcase'), /This month on Front Street[\s\S]*Country loaf[\s\S]*\$9/);
  if (shots) await page.screenshot({ path: 'test-results/showcase.png' });
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

await check('community: local help and ideas, no story section', async () => {
  const page = await newPage();
  await page.goto(`${base}/community/`);
  await page.waitForSelector('#init-title');
  assert.equal(await page.locator('#stories, #story-form').count(), 0);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

await browser.close();
server.close();
console.log(failures ? `\n${failures} failed` : '\nall end-to-end checks passed');
process.exit(failures ? 1 : 0);
