// Reel: the walk's new product close-up, filmed on the real walk (local build fed
// with the live market data), 1080x1920 at 30 fps.
// The visitor stops at Forever Amber Candles, then Meringue Suisse; each time the
// Chalet's products come up in close-up. Short captions, an end card.
// Usage: node reel-spotlight.mjs <market.json> out/week/<file>.mp4
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { serve } from '../tools/serve.mjs';
const { chromium } = createRequire(new URL('../', import.meta.url).pathname)('playwright');
const K = new URL('.', import.meta.url).pathname;
const DIST = new URL('../dist/', import.meta.url).pathname;
const FPS = 30;
const [marketFile, out] = process.argv.slice(2);

// the two makers first on the street, side by side
const SLUGS = ['forever-amber-candles', 'meringue-suisse'];
const market = JSON.parse(readFileSync(marketFile, 'utf8'));
const first = SLUGS.map((s) => market.businesses.find((b) => b.slug === s));
market.featured = first.map((b) => b.id);
mkdirSync(DIST + 'api', { recursive: true });
writeFileSync(DIST + 'api/market', JSON.stringify(market));
const cfg = DIST + 'assets/js/app/config.js';
writeFileSync(cfg, readFileSync(cfg, 'utf8').replace(/API_BASE: '[^']*'/, "API_BASE: 'http://localhost:8765'"));

const frames = `${K}clips/reel-spotlight/`;
rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true });

const s = await serve(8765);
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2, hasTouch: true });
await ctx.route('**/cloudflareinsights.com/**', (r) => r.abort());
const p = await ctx.newPage();
await p.clock.install({ time: new Date('2026-12-15T18:30:00Z') });
// one animation frame per video frame, on the page's own (controlled) clock
await p.addInitScript(() => {
  let q = [];
  const raf = (cb) => { q.push(cb); return q.length; };
  // locked, so the page clock installed by Playwright cannot put its own back
  Object.defineProperty(window, 'requestAnimationFrame', { get: () => raf, set: () => {}, configurable: false });
  Object.defineProperty(window, 'cancelAnimationFrame', { get: () => () => {}, set: () => {}, configurable: false });
  window.__raf = () => { const cbs = q; q = []; const t = performance.now(); cbs.forEach((cb) => cb(t)); };
});
await p.goto('http://localhost:8765/walk/', { waitUntil: 'networkidle' });
// from here the page's time moves only frame by frame, however long a screenshot takes
await p.clock.pauseAt(new Date('2026-12-15T18:31:00Z'));
for (let k = 0; k < 24; k++) { await p.clock.runFor(1000 / FPS); await p.evaluate(() => window.__raf()); }
await p.waitForTimeout(600);
// the products' photos loaded beforehand, so the close-ups never show half-loaded
await p.evaluate(async (urls) => { await Promise.all(urls.map((u) => new Promise((ok) => { const i = new Image(); i.onload = i.onerror = ok; i.src = u; }))); await document.fonts.ready; },
  first.flatMap((x) => [...(x.showcase || []).map((q) => q.url), ...(x.photos || []).map((q) => q.url)]).filter(Boolean));
await p.evaluate(() => {
  const st = document.createElement('style');
  st.textContent = `
    .walk-top, .walk-help { display: none !important; }
    .rl { position: fixed; left: 26px; right: 26px; top: 132px; z-index: 50; text-align: center; opacity: 0; transform: translateY(10px); transition: opacity .45s ease, transform .45s ease; pointer-events: none; }
    .rl.on { opacity: 1; transform: none; }
    .rl b { display: inline-block; font: 700 12px/1 var(--sans); letter-spacing: .18em; text-transform: uppercase; color: #fff; background: #b3121a; padding: 6px 10px; border-radius: 4px; margin-bottom: 8px; }
    .rl p { margin: 0 auto; max-width: 440px; font: 400 27px/1.18 var(--display); color: #1f1a16; background: rgba(251, 248, 242, .94); border: 2px solid #5e4430; border-radius: 10px; padding: 10px 14px; box-shadow: 0 8px 22px rgba(0,0,0,.25); }
    .rl small { display: block; margin-top: 4px; font: 600 14px/1.3 var(--sans); color: #6b5a48; }
    .rl-end { position: fixed; inset: 0; z-index: 60; display: grid; place-content: center; gap: 14px; text-align: center; padding: 0 36px; background: rgba(28, 22, 17, .86); color: #fbf8f2; opacity: 0; transition: opacity .6s ease; }
    .rl-end.on { opacity: 1; }
    .rl-end .k { font: 700 13px/1 var(--sans); letter-spacing: .2em; text-transform: uppercase; color: #f2c14e; }
    .rl-end h2 { margin: 0; font: 400 40px/1.1 var(--display); }
    .rl-end p { margin: 0; font: 500 18px/1.4 var(--sans); color: #e9dfcf; }
    .rl-end .u { margin-top: 6px; font: 700 24px/1 var(--display); color: #fff; }`;
  document.head.appendChild(st);
  const mk = (html, cls = 'rl') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; document.body.appendChild(d); return d; };
  window.__rl = {
    a: mk('<b>New on Front Street</b><p>Stop in front of a Chalet…<small>Two seconds is all it takes</small></p>'),
    b: mk('<p>…and its products come to you<small>Forever Amber Candles · Temecula</small></p>'),
    c: mk('<p>Meringue Suisse<small>Handcrafted Swiss meringues · Temecula</small></p>'),
    end: mk('<span class="k">Front Street Makers</span><h2>Take a walk down Front Street</h2><p>Stop at a Chalet, see its products, tap to step inside.</p><span class="u">FrontStreetMakers.com</span>', 'rl-end'),
  };
  const t0 = new WeakMap();
  window.__sync = () => { const now = performance.now(); for (const a of document.getAnimations()) { if (!t0.has(a)) t0.set(a, now - (a.currentTime || 0)); a.pause(); a.currentTime = Math.max(0, now - t0.get(a)); } };
});

// the script, in seconds
const DUR = 24;
const cues = [
  [0.6, () => p.evaluate(() => document.getElementById('walk-go').click())],
  [0.9, () => p.evaluate(() => window.__rl.a.classList.add('on'))],
  [4.2, () => p.evaluate(() => { window.__rl.a.classList.remove('on'); window.__rl.b.classList.add('on'); })],
  [11.0, () => p.evaluate(() => { window.__rl.b.classList.remove('on'); document.querySelector('.walk-fwd').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); })],
  [11.08, () => p.evaluate(() => document.querySelector('.walk-fwd').dispatchEvent(new PointerEvent('pointerup', { bubbles: true })))],
  [12.6, () => p.evaluate(() => window.__rl.c.classList.add('on'))],
  [20.6, () => p.evaluate(() => { window.__rl.c.classList.remove('on'); window.__rl.end.classList.add('on'); })],
];
const n = Math.round(DUR * FPS);
for (let i = 0; i < n; i++) {
  const t = i / FPS;
  while (cues.length && cues[0][0] <= t) await cues.shift()[1]();
  await p.evaluate(() => window.__sync());
  // a moment for a newly shown photo to paint
  if (await p.evaluate(() => [...document.querySelectorAll('.ws-frame img')].some((im) => !im.complete))) await p.waitForTimeout(400);
  await p.screenshot({ path: `${frames}${String(i + 1).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 });
  await p.clock.runFor(1000 / FPS);
  await p.evaluate(() => window.__raf());
}
await b.close(); s.close();
const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', `${frames}%04d.jpg`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-crf', '19', '-movflags', '+faststart', out], { stdio: 'inherit' });
console.log(r.status === 0 ? `${out}: ${n} frames` : 'ffmpeg failed');
