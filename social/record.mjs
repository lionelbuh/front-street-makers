// Renders kit.html?<query> to an MP4 (1080x1920, 30 fps) or to PNG stills.
// Usage: node record.mjs "type=mtm&m=wildbloom" out/file.mp4      (video)
//        node record.mjs "type=mtm&m=wildbloom" out/file 2,6.5     (stills at those seconds -> out/file-2.png ...)
//        node record.mjs "type=carousel&slide=cover" out/file.png  (one still)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, readdirSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
const { chromium } = createRequire(new URL('../', import.meta.url).pathname)('playwright');
const K = new URL('.', import.meta.url).pathname;
const [query, out, stills] = process.argv.slice(2);
// frame counts of the recorded site clips
const idx = {};
for (const d of readdirSync(K + 'clips')) if (statSync(K + 'clips/' + d).isDirectory()) idx[d] = readdirSync(K + 'clips/' + d).length;
writeFileSync(K + 'clips/index.json', JSON.stringify(idx));
const TYPES = { '.html': 'text/html', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png' };
const srv = createServer((req, res) => {
  const f = join(K, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(K) || !existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); res.end(readFileSync(f));
}).listen(0);
const port = srv.address().port;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await p.goto(`http://localhost:${port}/kit.html?${query}`, { waitUntil: 'networkidle' });
await p.evaluate(() => window.ready);
const v = p.locator('#v');
if (out.endsWith('.png')) { await p.evaluate(() => window.render(0)); await v.screenshot({ path: out }); }
else if (stills) { for (const t of stills.split(',').map(Number)) { await p.evaluate((t) => window.render(t), t); await v.screenshot({ path: `${out}-${t}.png` }); } }
else {
  const FPS = 30, DUR = await p.evaluate(() => window.DUR());
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'medium', '-crf', '19', '-c:a', 'aac', '-movflags', '+faststart', out]);
  for (let i = 0; i < Math.round(FPS * DUR); i++) {
    await p.evaluate((t) => window.render(t), i / FPS);
    const buf = await v.screenshot({ type: 'jpeg', quality: 93 });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
  }
  ff.stdin.end(); await new Promise((r) => ff.on('close', r));
}
if (errs.length) console.log('errors', errs);
await b.close(); srv.close();
