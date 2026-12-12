// Records short clips of the real site (local build fed with the live market data)
// as JPEG frame sequences in clips/<name>/, 1080x1920 at 30 fps.
// Usage: node site-clip.mjs arch | glide | street | chalet:<slug> | inside:<slug>
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
const { chromium } = createRequire(new URL('../', import.meta.url).pathname)('playwright');
const K = new URL('.', import.meta.url).pathname;
const DIST = new URL('../dist/', import.meta.url).pathname;
const FPS = 30;

// the live data, with every business on the street, served by the local build
const market = JSON.parse(readFileSync(K + 'market.json', 'utf8'));
market.featured = market.businesses.map((b) => b.id);
mkdirSync(DIST + 'api', { recursive: true });
writeFileSync(DIST + 'api/market', JSON.stringify(market));
const cfg = DIST + 'assets/js/app/config.js';
writeFileSync(cfg, readFileSync(cfg, 'utf8').replace(/API_BASE: '[^']*'/, "API_BASE: 'http://localhost:8765'"));

const [kind, slug] = process.argv[2].split(':');
const maker = slug ? JSON.parse(readFileSync(`${K}makers/${slug}.json`, 'utf8')) : null;
const name = process.argv[2].replace(':', '-');
const outDir = `${K}clips/${name}/`;
rmSync(outDir, { recursive: true, force: true }); mkdirSync(outDir, { recursive: true });

const s = await serve(8765);
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
await p.clock.install({ time: new Date('2026-12-05T18:30:00Z') });
await p.goto('http://localhost:8765/', { waitUntil: 'networkidle' });
await p.clock.runFor(800); await p.waitForTimeout(800);
await p.evaluate(() => document.fonts.ready);
await p.evaluate(() => {
  document.documentElement.style.setProperty('--street-h', '960px');
  const market = document.querySelector('.market'); market.dataset.scene = 'day';
  window.scrollTo(0, market.getBoundingClientRect().top + window.scrollY);
  const st = document.createElement('style'); st.textContent = 'html{scroll-behavior:auto!important}'; document.head.appendChild(st);
  const t0 = new WeakMap();
  window.__sync = () => { const now = performance.now(); for (const a of document.getAnimations()) { if (!t0.has(a)) t0.set(a, now - (a.currentTime || 0)); a.pause(); a.currentTime = Math.max(0, now - t0.get(a)); } };
});
const walkIn = async () => { await p.evaluate(() => document.getElementById('enter').click()); await p.clock.runFor(2500); await p.waitForTimeout(300); };
const SEL = maker ? `.stall[data-id="${maker.id}"]` : null;
const centre = () => p.evaluate((SEL) => {
  const street = document.getElementById('street'); const el = document.querySelector(SEL);
  const r = el.getBoundingClientRect(), sr = street.getBoundingClientRect();
  street.scrollLeft += (r.left + r.width / 2) - (sr.left + sr.width / 2);
  return street.scrollLeft;
}, SEL);
const inout = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const span = (t, a, z) => Math.max(0, Math.min(1, (t - a) / (z - a)));

let dur, step;
if (kind === 'arch') {
  dur = 3.4; let clicked = false;
  step = async (t) => {
    if (t >= 1.3 && !clicked) { clicked = true; await p.evaluate(() => document.getElementById('enter').click()); }
    await p.evaluate((z) => { const m = document.querySelector('.market'); m.style.transformOrigin = '50% 55%'; m.style.transform = clickedZoom(z); function clickedZoom(z) { return `scale(${z})`; } }, t < 1.3 ? 1 + 0.05 * t / 1.3 : 1);
  };
} else if (kind === 'glide' || kind === 'street') {
  await walkIn();
  const max = await p.evaluate(() => { const s = document.getElementById('street'); return s.scrollWidth - s.clientWidth; });
  dur = kind === 'glide' ? 3.0 : 9.0;
  const to = kind === 'glide' ? 1700 : max;
  step = (t) => p.evaluate((x) => { document.getElementById('street').scrollLeft = x; }, to * inout(span(t, 0.1, dur - 0.2)));
} else if (kind === 'chalet') {
  await walkIn(); await centre();
  dur = 3.0;
  step = (t) => p.evaluate(({ SEL, z }) => {
    const market = document.querySelector('.market');
    if (!market.dataset.ox) {
      const r = document.querySelector(SEL).getBoundingClientRect(), m = market.getBoundingClientRect();
      market.dataset.ox = r.left + r.width / 2 - m.left; market.dataset.oy = r.top + r.height * 0.55 - m.top;
    }
    market.style.transformOrigin = `${market.dataset.ox}px ${market.dataset.oy}px`;
    market.style.transform = `scale(${z})`;
  }, { SEL, z: 1.08 + 1.3 * (1 - inout(span(t, 0.2, 2.8))) });
} else if (kind === 'inside') {
  await walkIn(); await centre();
  dur = 3.2; let opened = false;
  step = async (t) => { if (t >= 0.4 && !opened) { opened = true; await p.evaluate((SEL) => document.querySelector(SEL).click(), SEL); } };
}

const n = Math.round(dur * FPS);
for (let i = 0; i < n; i++) {
  await step(i / FPS);
  await p.evaluate(() => window.__sync());
  await p.screenshot({ path: `${outDir}${String(i + 1).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 90 });
  await p.clock.runFor(1000 / FPS);
}
console.log(name, n, 'frames');
await b.close(); s.close();
