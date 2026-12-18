// Records short clips of the real walk (local build fed with the live market data)
// as JPEG frame sequences in clips/<name>/, 1080x1920 at 30 fps.
// Usage: node walk-clip.mjs inside:<maker>    arrives and steps inside the Chalet (7 s)
//        node walk-clip.mjs chalet:<maker>   the visitor arrives at the maker's Chalet,
//                                            its products come up in close-up (3.4 s) -> clips/chalet-<maker>/
//        node walk-clip.mjs stroll           a walk past a few Chalets (10 s) -> clips/stroll/
// First: npm run build, python3 fetch_makers.py (writes market.json).
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
const { chromium } = createRequire(new URL('../', import.meta.url).pathname)('playwright');
const K = new URL('.', import.meta.url).pathname;
const DIST = new URL('../dist/', import.meta.url).pathname;
const FPS = 30;

const [kind, slug] = process.argv[2].split(':');
const maker = slug ? JSON.parse(readFileSync(`${K}makers/${slug}.json`, 'utf8')) : null;
const name = process.argv[2].replace(':', '-');
const market = JSON.parse(readFileSync(K + 'market.json', 'utf8'));
// the maker's Chalet first on the street
if (maker) market.featured = [maker.id];
mkdirSync(DIST + 'api', { recursive: true });
writeFileSync(DIST + 'api/market', JSON.stringify(market));
const cfg = DIST + 'assets/js/app/config.js';
writeFileSync(cfg, readFileSync(cfg, 'utf8').replace(/API_BASE: '[^']*'/, "API_BASE: 'http://localhost:8765'"));

const outDir = `${K}clips/${name}/`;
rmSync(outDir, { recursive: true, force: true }); mkdirSync(outDir, { recursive: true });

const s = await serve(8765);
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2, hasTouch: true });
await ctx.route('**/cloudflareinsights.com/**', (r) => r.abort());
const p = await ctx.newPage();
await p.clock.install({ time: new Date('2026-12-18T18:30:00Z') });
// one animation frame per video frame, on the page's own (controlled) clock
await p.addInitScript(() => {
  let q = [];
  const raf = (cb) => { q.push(cb); return q.length; };
  Object.defineProperty(window, 'requestAnimationFrame', { get: () => raf, set: () => {}, configurable: false });
  Object.defineProperty(window, 'cancelAnimationFrame', { get: () => () => {}, set: () => {}, configurable: false });
  window.__raf = () => { const cbs = q; q = []; const t = performance.now(); cbs.forEach((cb) => cb(t)); };
});
await p.goto('http://localhost:8765/walk/', { waitUntil: 'networkidle' });
await p.clock.pauseAt(new Date('2026-12-18T18:31:00Z'));
const frame = async () => { await p.clock.runFor(1000 / FPS); await p.evaluate(() => window.__raf()); };
for (let k = 0; k < 24; k++) await frame();
await p.waitForTimeout(600);
const urls = (maker ? market.businesses.filter((x) => x.id === maker.id) : market.businesses)
  .flatMap((x) => [...(x.showcase || []).map((q) => q.url), ...(x.photos || []).map((q) => q.url)]).filter(Boolean);
await p.evaluate(async (urls) => { await Promise.all(urls.map((u) => new Promise((ok) => { const i = new Image(); i.onload = i.onerror = ok; i.src = u; }))); await document.fonts.ready; }, urls);
await p.evaluate(() => {
  const st = document.createElement('style');
  st.textContent = '.walk-top, .walk-help { display: none !important; }';
  document.head.appendChild(st);
  const t0 = new WeakMap();
  window.__sync = () => { const now = performance.now(); for (const a of document.getAnimations()) { if (!t0.has(a)) t0.set(a, now - (a.currentTime || 0)); a.pause(); a.currentTime = Math.max(0, now - t0.get(a)); } };
});
const fwd = () => p.evaluate(() => { const f = document.querySelector('.walk-fwd'); f.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); f.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); });

let dur, cues;
if (kind === 'chalet') {
  // walk in, unfilmed; filming starts just before the close-up comes up
  await p.evaluate(() => document.getElementById('walk-go').click());
  for (let k = 0; k < Math.round(3.2 * FPS); k++) await frame();
  dur = 3.4; cues = [];
} else if (kind === 'inside') {
  // arrives, steps inside the Chalet, then a slow look down its page
  await p.evaluate(() => document.getElementById('walk-go').click());
  for (let k = 0; k < Math.round(2.2 * FPS); k++) await frame();
  dur = 7;
  const scroll = (y) => p.evaluate((y) => {
    const el = [document.getElementById('profile'), document.querySelector('#profile .dialog-inner')].find((e) => e && e.scrollHeight > e.clientHeight + 20);
    if (el) el.scrollTop = y * (el.scrollHeight - el.clientHeight) * 0.55;
  }, y);
  cues = [[0.4, () => p.evaluate(() => document.querySelector('.wc-visit').click())]];
  for (let i = 0; i <= 60; i++) { const k = i / 60; cues.push([3.6 + k * 2.6, () => scroll(k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2)]); }
} else if (kind === 'stroll') {
  await p.evaluate(() => document.getElementById('walk-go').click());
  for (let k = 0; k < Math.round(0.8 * FPS); k++) await frame();
  dur = 10;
  cues = [[1.8, fwd], [4.4, fwd], [7.0, fwd]];
} else throw new Error('kind: chalet:<maker> | stroll');

const n = Math.round(dur * FPS);
for (let i = 0; i < n; i++) {
  const t = i / FPS;
  while (cues.length && cues[0][0] <= t) await cues.shift()[1]();
  await p.evaluate(() => window.__sync());
  if (await p.evaluate(() => [...document.querySelectorAll('.ws-frame img')].some((im) => !im.complete))) await p.waitForTimeout(400);
  await p.screenshot({ path: `${outDir}${String(i + 1).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 90 });
  await frame();
}
console.log(name, n, 'frames');
await b.close(); s.close();
