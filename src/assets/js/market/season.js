/*
 * Seasonal layer of the market (concept prototype).
 * One street, five interchangeable atmospheres. Only what is seasonal lives
 * here: sky and light, vegetation colours, the decoration along the Chalets'
 * eaves, planters at the Chalets' corners, lamp-post decorations and the
 * string lights. Architecture, Chalets, signs and shops never change.
 *
 * TH.SEASON is the theme in use: the approved one (TH.applySeason, with the
 * state the API returns), or the one previewed with ?season=<id>.
 */
(function () {
  'use strict';
  const TH = (window.TH = window.TH || {});
  const n = (v) => Math.round(v * 10) / 10;
  const ell = (x, y, rx, ry, a = '') => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" ${a}/>`;
  const circ = (x, y, r, a = '') => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" ${a}/>`;
  const rng = (seed) => { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); };

  /* ---------- shared drawing helpers ---------- */
  // a swag along the eaves of a Chalet (drawing units: eave from x 22 to 218, y 118)
  const SWAG = (() => { let d = 'M22,118'; for (let i = 0; i < 4; i++) d += ' q24.5,16 49,0'; return d; })();
  const swagPoint = (t) => { const seg = Math.min(3, Math.floor(t * 4)), u = t * 4 - seg; return [22 + seg * 49 + u * 49, 118 + 2 * u * (1 - u) * 16]; };
  // small leaves dotted along the swag
  function leafSwag(cols, seed, opts = {}) {
    const r = rng(seed);
    let s = `<path d="${SWAG}" stroke="${opts.stem || '#5b6b45'}" stroke-width="${opts.width || 3}" fill="none" stroke-linecap="round"/>`;
    for (let i = 0; i <= 60; i++) {
      const [x, y] = swagPoint(i / 60);
      const a = (r() - 0.5) * 120;
      s += ell(x + (r() - 0.5) * 4, y + (r() - 0.3) * 5, opts.lw || 4.2, opts.lh || 2.2, `fill="${cols[Math.floor(r() * cols.length)]}" transform="rotate(${n(a)} ${n(x)} ${n(y)})"`);
    }
    return s;
  }
  function blossoms(cols, seed, count, size = 2.4) {
    const r = rng(seed);
    let s = '';
    for (let i = 0; i < count; i++) {
      const [x, y] = swagPoint((i + 0.5) / count);
      const c = cols[i % cols.length];
      for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 + r(); s += circ(x + Math.cos(a) * size, y + 2 + Math.sin(a) * size, size * 0.9, `fill="${c}"`); }
      s += circ(x, y + 2, size * 0.6, 'fill="#e9c35a"');
    }
    return s;
  }
  // a planter seen from a little above: box or pot, with what grows in it
  const box = (w, h, fill, edge) => `<path d="M0,10 h${w} l-4,${h} h-${w - 8} Z" fill="${fill}" stroke="${edge}" stroke-width="2"/><path d="M-2,8 h${w + 4} v5 h-${w + 4} Z" fill="${edge}"/>`;
  const pot = (cx, w, h, fill = '#b8643c', rim = '#9a4f2d') => `<path d="M${cx - w / 2},${60 - h} h${w} l-${w * 0.14},${h} h-${w * 0.72} Z" fill="${fill}"/><rect x="${cx - w / 2 - 2}" y="${60 - h - 4}" width="${w + 4}" height="7" rx="1.5" fill="${rim}"/>`;
  function tuft(cx, y, cols, seed, spread = 30, count = 16, size = 6) {
    const r = rng(seed);
    let s = '';
    for (let i = 0; i < count; i++) s += ell(cx + (r() - 0.5) * spread, y - r() * size * 2.2, size * (0.6 + r() * 0.5), size * (0.45 + r() * 0.35), `fill="${cols[Math.floor(r() * cols.length)]}"`);
    return s;
  }
  function flowers(cx, y, cols, seed, spread = 30, count = 8, size = 3) {
    const r = rng(seed);
    let s = '';
    for (let i = 0; i < count; i++) {
      const x = cx + (r() - 0.5) * spread, yy = y - 4 - r() * size * 4, c = cols[i % cols.length];
      for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; s += circ(x + Math.cos(a) * size * 0.8, yy + Math.sin(a) * size * 0.8, size * 0.7, `fill="${c}"`); }
      s += circ(x, yy, size * 0.45, 'fill="#e6bf4f"');
    }
    return s;
  }
  function pumpkin(cx, y, w, col = '#c8692a', seed = 1) {
    const h = w * 0.62;
    let s = ell(cx, y - h / 2, w / 2, h / 2, `fill="${col}"`);
    s += ell(cx - w * 0.2, y - h / 2, w * 0.18, h / 2 - 1, 'fill="rgba(0,0,0,.08)"') + ell(cx + w * 0.2, y - h / 2, w * 0.18, h / 2 - 1, 'fill="rgba(0,0,0,.08)"');
    s += ell(cx, y - h / 2, w * 0.12, h / 2 - 1, 'fill="rgba(255,255,255,.08)"');
    s += `<path d="M${cx},${y - h + 1} q1,-5 4,-6" stroke="#5b4a2b" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
    return s;
  }


  /* ---------- pots along the street (as in a village street lined with plants) ---------- */
  // a cluster of three terracotta pots, drawn in a 140 x 90 box, ground at y 80
  function potCluster(plant, seed, potCol = ['#b8643c', '#9a4f2d']) {
    const P = [[28, 38, 30], [78, 30, 24], [116, 22, 18]]; // cx, width, height
    let s = ell(70, 82, 70, 7, 'fill="rgba(30,20,10,.22)"');
    P.forEach(([cx, w, h], k) => {
      const top = 80 - h;
      s += plant(cx, top, w, seed * 7 + k, k);
      s += `<path d="M${cx - w / 2},${top} h${w} l-${n(w * 0.14)},${h} h-${n(w * 0.72)} Z" fill="${potCol[0]}"/><rect x="${n(cx - w / 2 - 2)}" y="${top - 4}" width="${w + 4}" height="7" rx="1.5" fill="${potCol[1]}"/><path d="M${n(cx - w / 2 + 3)},${top + 4} v${h - 6}" stroke="rgba(255,255,255,.12)" stroke-width="3"/>`;
    });
    return s;
  }
  const bush = (greens, blooms, bloomSize = 3, count = 9) => (cx, top, w, seed) =>
    tuft(cx, top + 2, greens, seed, w * 1.15, 18, w * 0.2) + (blooms ? flowers(cx, top - w * 0.12, blooms, seed + 1, w * 1.05, count, bloomSize) : '');
  function boxBall(cx, top, w, seed) {
    return circ(cx, top - w * 0.42, w * 0.5, 'fill="#4f6a3c"') + tuft(cx, top - w * 0.2, ['#5f7d47', '#45603a'], seed, w * 0.8, 10, w * 0.14) + ell(cx - w * 0.15, top - w * 0.6, w * 0.16, w * 0.1, 'fill="rgba(255,255,255,.12)"');
  }
  function tulips(cols) {
    return (cx, top, w, seed) => {
      const r = rng(seed); let s = '';
      for (let i = 0; i < 6; i++) {
        const x = cx + (r() - 0.5) * w * 0.8, h = w * (0.55 + r() * 0.35), c = cols[i % cols.length];
        s += `<path d="M${n(x)},${top} q${n((r() - 0.5) * 6)},-${n(h / 2)} 0,-${n(h)}" stroke="#5f8a45" stroke-width="2" fill="none"/>`;
        s += `<path d="M${n(x - 4)},${n(top - h)} q0,-8 4,-9 q4,1 4,9 q-4,3 -8,0 Z" fill="${c}"/>`;
      }
      return s + tuft(cx, top + 2, ['#6f9a52', '#5f8a45'], seed + 3, w, 6, w * 0.14);
    };
  }
  function grass(cx, top, w, seed, col = '#b8a36a') {
    const r = rng(seed); let s = '';
    for (let i = 0; i < 12; i++) s += `<path d="M${n(cx + (r() - 0.5) * w * 0.4)},${top} q${n((r() - 0.5) * w)},-${n(w * 0.6)} ${n((r() - 0.5) * w * 1.2)},-${n(w * (0.8 + r() * 0.5))}" stroke="${col}" stroke-width="1.8" fill="none"/>`;
    return s;
  }
  const fir = (cx, top, w) => firTree(cx, top + 4).replace(/^/, '');


  /* ---------- the season's centrepiece, between the Chalets (300 x 300, ground at y 292) ---------- */
  const shadow = (w = 120) => ell(150, 292, w, 8, 'fill="rgba(30,20,10,.22)"');
  // December: a tall decorated fir with warm lights, baubles, a star and parcels at its foot
  function xmasTree(seed) {
    const r = rng(seed);
    let s = shadow(110) + `<rect x="142" y="246" width="16" height="40" fill="#5a3a22"/>`;
    const tiers = [[40, 96, 34], [80, 140, 52], [122, 186, 70], [164, 232, 86], [204, 272, 100]];
    tiers.forEach(([top, bot, half], k) => {
      let d = `M150,${top} L${150 + half},${bot}`;
      for (let j = 0; j < 6; j++) { const x1 = 150 + half - ((j + 1) * 2 * half) / 6, xm = (x1 + 150 + half - (j * 2 * half) / 6) / 2; d += ` Q${n(xm)},${bot + 9} ${n(x1)},${bot}`; }
      d += ' Z';
      s += `<path d="${d}" fill="${['#24503a', '#2a5a40', '#2f6446', '#336a4a', '#2c5e44'][k]}"/>`;
      s += `<path d="M150,${top} L${150 - half * 0.9},${bot - 2} L${150 - half * 0.35},${bot - 2} Z" fill="rgba(0,0,0,.12)"/>`;
    });
    // light strands across the tree
    for (let k = 0; k < 5; k++) {
      const y0 = 70 + k * 42, half = 28 + k * 16;
      s += `<path d="M${150 - half},${y0} Q150,${y0 + 22} ${150 + half},${y0 + 6}" stroke="#c9a24a" stroke-width="1.4" fill="none" opacity=".8"/>`;
      for (let j = 0; j <= 6; j++) { const t = j / 6, x = 150 - half + t * half * 2, y = (1 - t) * (1 - t) * y0 + 2 * t * (1 - t) * (y0 + 22) + t * t * (y0 + 6); s += circ(x, y, 2.6, 'fill="#fff0c0"') + circ(x, y, 5, 'fill="rgba(255,220,140,.35)"'); }
    }
    // baubles
    for (let k = 0; k < 22; k++) {
      const y = 70 + r() * 195, half = 20 + ((y - 40) / 232) * 90, x = 150 + (r() - 0.5) * half * 1.5;
      s += circ(x, y, 4.6, `fill="${['#b5302a', '#d8b04a', '#b5302a', '#e9e3d6'][k % 4]}"`) + circ(x - 1.4, y - 1.4, 1.4, 'fill="rgba(255,255,255,.55)"');
    }
    // star
    s += `<path d="M150,14 l6,14 l15,1 l-12,9 l4,15 l-13,-8 l-13,8 l4,-15 l-12,-9 l15,-1 Z" fill="#e6bf4f" stroke="#b08a2e" stroke-width="1.2"/>`;
    // parcels
    [[92, 262, 34, 28, '#b5302a', '#e6bf4f'], [124, 270, 26, 20, '#2f5a37', '#e9e3d6'], [176, 266, 30, 24, '#e9e3d6', '#b5302a'], [204, 272, 22, 18, '#8a2a24', '#e6bf4f']].forEach(([x, y, w, h, c, rb]) => {
      s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/><rect x="${x + w / 2 - 2.5}" y="${y}" width="5" height="${h}" fill="${rb}"/><rect x="${x}" y="${y + h / 2 - 2.5}" width="${w}" height="5" fill="${rb}"/>`;
      s += `<path d="M${x + w / 2},${y} q-9,-10 -12,-2 q3,5 12,2 q9,-10 12,-2 q-3,5 -12,2" fill="none" stroke="${rb}" stroke-width="2.6"/>`;
    });
    return s;
  }
  // January to March: two lemon and orange trees in big pots and a crate of citrus (winter fruit in Temecula)
  function citrus(seed) {
    let s = shadow(130);
    const tree = (cx, fruit, sd) => {
      const r = rng(sd);
      let t = `<path d="M${cx},236 v-70" stroke="#6b5038" stroke-width="7"/>`;
      t += circ(cx, 140, 52, 'fill="#3f6a3e"') + circ(cx - 22, 128, 30, 'fill="#4d7a48"') + circ(cx + 24, 150, 30, 'fill="#365e38"') + circ(cx + 6, 116, 26, 'fill="#5a8752"');
      for (let k = 0; k < 18; k++) { const a = r() * Math.PI * 2, d = 12 + r() * 36; t += ell(cx + Math.cos(a) * d, 140 + Math.sin(a) * d, 4, 3, `fill="${['#5f8f55', '#2f5432'][k % 2]}" transform="rotate(${n(a * 57)} ${n(cx + Math.cos(a) * d)} ${n(140 + Math.sin(a) * d)})"`); }
      for (let k = 0; k < 13; k++) { const a = r() * Math.PI * 2, d = 10 + r() * 38; t += circ(cx + Math.cos(a) * d, 140 + Math.sin(a) * d, 5.6, `fill="${fruit}"`) + circ(cx + Math.cos(a) * d - 1.6, 140 + Math.sin(a) * d - 1.6, 1.6, 'fill="rgba(255,255,255,.5)"'); }
      t += `<path d="M${cx - 36},236 h72 l-8,54 h-56 Z" fill="#b8643c"/><rect x="${cx - 40}" y="230" width="80" height="10" rx="2" fill="#9a4f2d"/><path d="M${cx - 26},244 v42" stroke="rgba(255,255,255,.12)" stroke-width="5"/>`;
      return t;
    };
    s += tree(62, '#efc23a', seed) + tree(238, '#e8842e', seed + 5);
    // a crate of oranges and lemons
    s += `<rect x="112" y="252" width="76" height="38" fill="#b38a60"/><rect x="112" y="252" width="76" height="6" fill="#8a6644"/><path d="M112,270 h76" stroke="#8a6644" stroke-width="2"/>`;
    for (let k = 0; k < 9; k++) s += circ(120 + k * 7.5, 248 - (k % 2) * 4, 6, `fill="${k % 3 ? '#e8842e' : '#efc23a'}"`);
    return s;
  }
  // April to June: a wooden flower cart full of pots
  function flowerCart(seed) {
    let s = shadow(130);
    // wheels and frame
    s += `<path d="M40,226 h220 l-10,40 h-200 Z" fill="#a3764a"/><path d="M40,226 h220" stroke="#7b5230" stroke-width="6"/><path d="M60,240 h180 M56,254 h188" stroke="rgba(60,35,18,.35)" stroke-width="2"/>`;
    s += `<path d="M260,232 l34,-24" stroke="#7b5230" stroke-width="6" stroke-linecap="round"/>`;
    [[78, 268], [222, 268]].forEach(([x, y]) => (s += circ(x, y, 22, 'fill="none" stroke="#5e4430" stroke-width="6"') + circ(x, y, 4, 'fill="#5e4430"') + [0, 45, 90, 135].map((a) => `<path d="M${n(x + Math.cos(a / 57.3) * 20)},${n(y + Math.sin(a / 57.3) * 20)} L${n(x - Math.cos(a / 57.3) * 20)},${n(y - Math.sin(a / 57.3) * 20)}" stroke="#5e4430" stroke-width="2.6"/>`).join('')));
    // pots of flowers on the cart, two rows
    const cols = [['#f0a7bb', '#f8d5de'], ['#f2cf6e', '#fff2c2'], ['#c4b1e2', '#e3d9f3'], ['#ffffff', '#f4efe2'], ['#e8653d', '#f3a36a'], ['#f0a7bb', '#ffffff']];
    for (let row = 0; row < 2; row++) for (let k = 0; k < 6; k++) {
      const cx = 66 + k * 34 + row * 17, base = 226 - row * 22, cs = cols[(k + row * 3) % cols.length];
      if (row && k === 5) continue;
      s += tuft(cx, base - 18, ['#5f8a45', '#73a058'], seed + k + row * 7, 30, 12, 6) + flowers(cx, base - 18, cs, seed + k * 3 + row, 28, 6, 3.4);
      s += `<path d="M${cx - 13},${base - 20} h26 l-3,20 h-20 Z" fill="#b8643c"/><rect x="${cx - 15}" y="${base - 23}" width="30" height="5" rx="1" fill="#9a4f2d"/>`;
    }
    // a little chalkboard
    s += `<rect x="252" y="176" width="40" height="30" rx="2" fill="#2f3431" stroke="#8a6644" stroke-width="3"/><path d="M260,186 h24 M260,194 h16" stroke="#f1ede2" stroke-width="2" stroke-linecap="round"/>`;
    return s;
  }
  // July to September: a café corner in the shade of a big parasol, an olive in a pot
  function parasol(seed) {
    let s = shadow(140) + ell(150, 286, 110, 10, 'fill="rgba(30,20,10,.12)"');
    s += `<path d="M150,64 v222" stroke="#5e4430" stroke-width="5"/>`;
    // canopy: alternating terracotta and cream panels
    for (let k = 0; k < 8; k++) {
      const x0 = 30 + k * 30, x1 = x0 + 30;
      s += `<path d="M150,40 L${x0},92 Q${(x0 + x1) / 2},102 ${x1},92 Z" fill="${k % 2 ? '#f1e6cf' : '#c4623a'}"/>`;
    }
    s += `<path d="M30,92 ${Array.from({ length: 8 }, (_, k) => `Q${45 + k * 30},102 ${60 + k * 30},92`).join(' ')}" fill="none" stroke="rgba(0,0,0,.15)" stroke-width="1.5"/>` + circ(150, 38, 5, 'fill="#5e4430"');
    // bistro table and two chairs
    s += ell(150, 222, 38, 8, 'fill="#3d5a4a"') + `<path d="M150,228 v52 M136,286 h28" stroke="#2f4a3c" stroke-width="4"/>`;
    s += `<rect x="134" y="206" width="12" height="14" rx="2" fill="#f4efe2"/>` + circ(160, 214, 6, 'fill="#efc23a"');
    [[94, 1], [206, -1]].forEach(([x, d]) => (s += `<path d="M${x},286 v-46 h${-d * -0} M${x - 16},240 h32 M${x - d * 16},240 v-34" stroke="#2f4a3c" stroke-width="4" fill="none"/><path d="M${x - 16},286 l4,-46 M${x + 16},286 l-4,-46" stroke="#2f4a3c" stroke-width="3"/>`));
    // an olive in a terracotta pot, and lavender
    s += tuft(262, 216, ['#8f9b6a', '#a2aa78', '#7d8a5a'], seed, 50, 26, 8) + `<path d="M262,250 v-30" stroke="#6b5038" stroke-width="4"/><path d="M244,250 h36 l-5,38 h-26 Z" fill="#c27046"/><rect x="241" y="245" width="42" height="7" rx="1.5" fill="#a3583a"/>`;
    s += tuft(36, 272, ['#8a7fb8', '#9d93c6', '#7c71a8'], seed + 3, 46, 26, 4) + `<path d="M18,268 h36 l-4,22 h-28 Z" fill="#b8643c"/>`;
    return s;
  }
  // October and November: hay bales, pumpkins, a wine barrel of mums and corn stalks (wine country)
  function harvest(seed) {
    let s = shadow(140);
    // corn stalks behind
    for (let k = 0; k < 7; k++) { const x = 30 + k * 7; s += `<path d="M${x},288 q${(k - 3) * 3},-80 ${(k - 3) * 9},-150" stroke="${k % 2 ? '#c9a25a' : '#b38a4a'}" stroke-width="4" fill="none"/><path d="M${x},220 q${k % 2 ? 14 : -14},-8 ${k % 2 ? 20 : -20},6" stroke="#c9a25a" stroke-width="3" fill="none"/>`; }
    s += `<path d="M24,236 h40" stroke="#8a3b24" stroke-width="5"/>`;
    // hay bales
    const bale = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="#d8b46a"/><path d="M${x},${y + h * 0.33} h${w} M${x},${y + h * 0.66} h${w}" stroke="#b8944e" stroke-width="2"/><path d="M${x + w * 0.25},${y} v${h} M${x + w * 0.75},${y} v${h}" stroke="#8a6a3a" stroke-width="2.4"/>` + grassy(x, y, w);
    const grassy = (x, y, w) => { let g = ''; for (let k = 0; k < 10; k++) g += `<path d="M${x + 4 + k * (w - 8) / 9},${y + 1} l${k % 2 ? 3 : -3},-5" stroke="#c9a25a" stroke-width="1.4"/>`; return g; };
    s += bale(70, 236, 110, 52) + bale(120, 186, 96, 50);
    s += pumpkin(110, 236, 44, '#c8692a') + pumpkin(150, 236, 30, '#e2c9a0') + pumpkin(166, 186, 40, '#d07a32') + pumpkin(198, 290, 36, '#c8692a') + pumpkin(64, 292, 26, '#b5572a');
    // wine barrel with chrysanthemums
    s += `<path d="M224,232 q-6,28 0,56 h52 q6,-28 0,-56 Z" fill="#7a4a2c"/><path d="M222,244 h56 M222,276 h56" stroke="#3d3a36" stroke-width="4"/><path d="M236,232 q-3,28 0,56 M250,232 v56 M264,232 q3,28 0,56" stroke="rgba(0,0,0,.18)" stroke-width="2"/>`;
    s += tuft(250, 230, ['#6e6a3a', '#5a5a32'], seed, 56, 14, 7) + flowers(250, 230, ['#d98a38', '#b5482c', '#e0ad4a'], seed + 2, 54, 16, 4.2);
    return s;
  }

  /* ---------- the five themes ---------- */
  const THEMES = {
    /* January to March: fresh, light, minimal */
    fresh: {
      id: 'fresh', eaveLights: false, label: 'Fresh Village', months: 'January to March',
      bed: ['#ffffff', '#f4efe2', '#e9eef2'],
      pots: (seed) => potCluster((cx, top, w, sd, k) => k === 0 ? boxBall(cx, top, w, sd) : bush(['#5f7f4a', '#77955c'], ['#ffffff', '#f4efe2'], 2.4, 5)(cx, top, w, sd), seed),
      sky: ['#5d9fd6', '#9cc8ea', '#d4e8f2', '#eef2e8'], grass: '#93ad6c', paving: '#d6cbb6', boards: '#a3835f',
      light: 'linear-gradient(180deg, rgba(235,244,252,.16), rgba(255,255,255,.05) 55%, transparent)',
      tree: { greens: ['#6f8a4e', '#82995a', '#97ab6a', '#5e7744'], strand: '#7d9459' },
      eaves: () => leafSwag(['#7d9a63', '#92ab75', '#6a8656', '#a5b98a'], 3, { stem: '#6d7f56', width: 2.4, lw: 3.6, lh: 1.8 }),
      planter: (seed) => box(64, 18, '#a88158', '#7b5a3c').replace(/^/, '') + tuft(32, 12, ['#5f7f4a', '#77955c', '#8aa96b'], seed, 54, 18, 6) + flowers(32, 10, ['#f4f1e8', '#ffffff'], seed + 1, 50, 5, 2.4),
      lamp: () => '',
      festoon: 'bunting', bunting: ['#f7f4ec', '#a9c2a0', '#f7f4ec', '#efd27a'],
      feature: citrus,
    },
    /* April to June: flowers, window boxes, soft pastels */
    spring: {
      id: 'spring', eaveLights: false, label: 'Spring Market', months: 'April to June',
      bed: ['#f0a7bb', '#f8d5de', '#ffffff', '#c4b1e2', '#f2cf6e'],
      pots: (seed) => potCluster((cx, top, w, sd, k) => k === 1 ? tulips(['#f2a7bb', '#f6d48a', '#ffffff', '#c9b6e4'])(cx, top, w, sd) : bush(['#6f9a52', '#5f8a45'], ['#f0a7bb', '#f8d5de', '#ffffff', '#c4b1e2'], 3, 10)(cx, top, w, sd), seed),
      sky: ['#4a9ad8', '#8cc5ee', '#cfe7f5', '#f1f3e4'], grass: '#8fb35f', paving: '#d8ccb4', boards: '#a3835f',
      light: 'radial-gradient(120% 90% at 70% -10%, rgba(255,244,222,.16), transparent 65%)',
      tree: { greens: ['#6f9450', '#86a85e', '#9cbc72', '#5f8045'], strand: '#86a85e', blossom: ['#f1c3cf', '#f8dde4', '#fdf3f5'] },
      eaves: () => leafSwag(['#7da35e', '#93b673'], 7, { stem: '#6b8a52', width: 2.2, lw: 3.2, lh: 1.6 }) + blossoms(['#f0b8c8', '#fbe0e6', '#f6d48a', '#c9b6e4'], 7, 9, 2.5),
      planter: (seed) => box(64, 18, '#efe7d6', '#b7a283') + tuft(32, 12, ['#5f8a45', '#73a058'], seed, 56, 14, 5) + flowers(32, 12, ['#f0a7bb', '#f6d1dc', '#f2cf6e', '#c4b1e2', '#ffffff'], seed, 54, 11, 3),
      lamp: (seed) => basket(['#f0a7bb', '#f8d5de', '#ffffff', '#c4b1e2'], seed),
      festoon: 'bunting', bunting: ['#f3b8c8', '#f6dc8e', '#bcdcae', '#cbbde8', '#ffffff'],
      feature: flowerCart,
    },
    /* July to September: California sun, terracotta, sage, olive */
    summer: {
      id: 'summer', eaveLights: false, label: 'California Summer Market', months: 'July to September',
      bed: ['#c2367a', '#e8653d', '#9d93c6', '#d6478c'],
      pots: (seed) => potCluster((cx, top, w, sd, k) => k === 0 ? bush(['#5d7a3e', '#6f8a4a'], ['#c2367a', '#d6478c', '#e8609e'], 3.4, 16)(cx, top, w, sd) : k === 1 ? bush(['#6a8a45', '#5a7a3a'], ['#d8452f', '#e8653d', '#f08a5a'], 3, 9)(cx, top, w, sd) : tuft(cx, top + 2, ['#8a7fb8', '#9d93c6'], sd, w, 12, w * 0.16), seed),
      sky: ['#2e8fd6', '#73bdea', '#c6e6f3', '#f4ecd6'], grass: '#b3ad6a', paving: '#ddcdb0', boards: '#ab865c',
      light: 'radial-gradient(120% 100% at 85% -15%, rgba(255,206,120,.30), rgba(255,196,110,.10) 55%, transparent 85%)',
      tree: { greens: ['#7d8a5a', '#909c69', '#a2aa78', '#6d7a4f'], strand: '#8f9a68' },
      eaves: () => leafSwag(['#8e9c6c', '#a3ad80', '#7b8a5c'], 11, { stem: '#7a7d58', width: 2.2, lw: 4, lh: 1.6 }) + blossoms(['#c2467a', '#d65b8e'], 11, 5, 2.2),
      planter: (seed) => pot(18, 26, 28) + tuft(18, 34, ['#8a7fb8', '#9d93c6', '#7c71a8'], seed, 20, 14, 3.2) + tuft(18, 36, ['#8f9b6a'], seed + 2, 22, 6, 3)
        + pot(50, 30, 22, '#c27046', '#a3583a') + agave(50, 38),
      lamp: (seed) => basket(['#c2467a', '#d65b8e', '#e7849f'], seed, ['#7f8c5a', '#93a06b']),
      festoon: 'bunting', bunting: ['#c4623a', '#efc23a', '#3f8a8c', '#e98a6a', '#f1e6cf'],
      feature: parasol,
    },
    /* October and November: warm wood, foliage, pumpkins */
    autumn: {
      id: 'autumn', label: 'Autumn Village', months: 'October and November',
      bed: ['#d98a38', '#c8692a', '#e0ad4a', '#b5482c'],
      pots: (seed) => potCluster((cx, top, w, sd, k) => k === 2 ? grass(cx, top, w, sd) : bush(['#6e6a3a', '#5a5a32'], k ? ['#e0a53e', '#e8c25a'] : ['#c8692a', '#b5482c', '#d98a38'], 3, 14)(cx, top, w, sd), seed) + pumpkin(132, 82, 20, '#d07a32'),
      sky: ['#4c8fca', '#93bfe0', '#e3d9c4', '#efd9b4'], grass: '#a3a067', paving: '#d3c3a6', boards: '#9a7550',
      light: 'radial-gradient(120% 100% at 80% -15%, rgba(255,170,90,.28), rgba(220,130,60,.12) 55%, rgba(160,90,40,.06))',
      tree: { greens: ['#b8743a', '#c9963f', '#8f6a32', '#7d7a44', '#a85a2e', '#6e7445'], strand: '#9a7a3c' },
      eaves: () => leafSwag(['#b4572a', '#cf7b31', '#a8432a', '#d9a043', '#8a6a35'], 5, { stem: '#6e4f2c', width: 2.6, lw: 4, lh: 2.4 }),
      planter: (seed) => box(64, 18, '#8e6a45', '#6b4a2e') + tuft(32, 12, ['#c86a2c', '#d98a38', '#b5482c', '#e0ad4a'], seed, 54, 18, 4.2)
        + pumpkin(10, 60, 22, '#c8692a') + pumpkin(56, 60, 16, '#e2c9a0'),
      lamp: () => sheaf(),
      festoon: 'bulbs',
      feature: harvest,
    },
    /* December: the Christmas market as it is today */
    christmas: {
      id: 'christmas', label: 'Christmas Market', months: 'December',
      bed: ['#b5302a', '#ffffff', '#c8413a'],
      pots: (seed) => potCluster((cx, top, w, sd, k) => k === 0 ? firTree(cx, top + 2) : bush(['#3f6a42', '#4d7a4c'], k === 1 ? ['#b5302a', '#c8413a'] : ['#ffffff', '#f2efe6'], 3.2, 8)(cx, top, w, sd), seed, ['#7a3a2c', '#5e2c22']),
      sky: ['#3f86c8', '#86b8e0', '#cfe2ee', '#eef0ea'], grass: '#7f9a62', paving: null, boards: null, light: 'linear-gradient(180deg, rgba(215,230,245,.12), transparent 60%)',
      tree: null,
      eaves: (canopy) => {
        let s = `<path d="${SWAG}" stroke="#24503a" stroke-width="12" fill="none" stroke-linecap="round"/><path d="${SWAG}" stroke="#3f7350" stroke-width="5" stroke-dasharray="3 5" fill="none"/>`;
        for (let k = 0; k < 16; k++) { const [x, y] = swagPoint((k + 0.5) / 16); s += circ(x, y + 6, 3, `fill="${['#d8b04a', '#b5302a', '#fff0c0'][k % 3]}"`); }
        [22, 71, 120, 169, 218].forEach((x) => (s += `<path d="M${x},118 q-12,-10 -14,0 q4,6 14,0 q12,-10 14,0 q-4,6 -14,0 M${x},118 l-6,13 M${x},118 l6,13" fill="#b5302a" stroke="#b5302a" stroke-width="3.4" stroke-linejoin="round"/>`));
        return s;
      },
      planter: (seed) => pot(30, 30, 20, '#7a3a2c', '#5e2c22') + firTree(30, 42) ,
      lamp: () => wreath(),
      festoon: 'bulbs',
      feature: xmasTree,
    },
  };

  function agave(cx, y) {
    let s = '';
    [-60, -35, -12, 12, 35, 60].forEach((a, i) => (s += `<path d="M${cx},${y} q${n(Math.sin(a * Math.PI / 180) * 10)},-10 ${n(Math.sin(a * Math.PI / 180) * 20)},${n(-14 - (i % 2) * 6)}" stroke="${i % 2 ? '#8fa08a' : '#7b8f7c'}" stroke-width="4.4" fill="none" stroke-linecap="round"/>`));
    return s;
  }
  function firTree(cx, y) {
    let s = `<path d="M${cx},${y - 44} L${cx + 15},${y - 22} h-6 L${cx + 19},${y - 4} H${cx - 19} L${cx - 9},${y - 22} h-6 Z" fill="#2f5a37"/>`;
    [[-6, -30], [5, -22], [-9, -12], [8, -9], [0, -16]].forEach(([dx, dy], i) => (s += circ(cx + dx, y + dy, 1.8, `fill="${i % 2 ? '#fff1c9' : '#b5302a'}"`)));
    return s + circ(cx, y - 45, 2.6, 'fill="#e2b33f"');
  }
  // lamp-post pieces, drawn in the lamp's own drawing (post at x 60, head at y 60)
  function wreath() {
    let s = circ(60, 205, 17, 'fill="none" stroke="#2f5a37" stroke-width="9"') + circ(60, 205, 17, 'fill="none" stroke="#4a7a50" stroke-width="3" stroke-dasharray="3 4"');
    [[0, -17], [12, 12], [-13, 10]].forEach(([dx, dy]) => (s += circ(60 + dx, 205 + dy, 2.2, 'fill="#b5302a"')));
    return s + `<path d="M53,225 l7,-4 l7,4 l-2,10 l-5,-5 l-5,5 Z" fill="#b5302a"/>`;
  }
  function basket(cols, seed = 1, greens = ['#6f9450', '#86a85e']) {
    // hangs from a small bracket on the post, left side
    let s = `<path d="M54,150 h-22 M38,150 v8" stroke="#2d2a26" stroke-width="2.4" fill="none"/><path d="M38,158 l-12,14 M38,158 l12,14" stroke="#2d2a26" stroke-width="1.2"/>`;
    s += `<path d="M23,172 h30 q-2,13 -15,13 q-13,0 -15,-13 Z" fill="#7b5a3c"/>`;
    const r = rng(seed);
    for (let i = 0; i < 8; i++) s += `<path d="M${n(25 + r() * 26)},176 q${n(-3 + r() * 6)},10 ${n(-2 + r() * 4)},${n(14 + r() * 10)}" stroke="${greens[i % greens.length]}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    s += tuft(38, 174, greens, seed + 3, 30, 10, 4);
    s += flowers(38, 174, cols, seed + 4, 30, 8, 2.6);
    return s;
  }
  function sheaf() {
    // a small bundle of wheat and leaves tied to the post with a ribbon
    let s = '';
    for (let i = -4; i <= 4; i++) s += `<path d="M60,236 l${i * 2.2},-40" stroke="#c9a25a" stroke-width="2" />` + ell(60 + i * 2.2 * 1.05, 192, 2, 5, 'fill="#d8b46a"');
    s += ell(50, 222, 7, 3.4, 'fill="#b5572a" transform="rotate(-30 50 222)"') + ell(70, 224, 7, 3.4, 'fill="#cf7b31" transform="rotate(30 70 224)"');
    return s + `<path d="M52,228 h16" stroke="#8a3b24" stroke-width="5"/><path d="M60,229 l-6,12 M60,229 l6,12" stroke="#8a3b24" stroke-width="2.4"/>`;
  }

  /* ---------- which theme the live street shows ----------
     Nothing seasonal appears without the admin's approval. Each theme carries a
     version computed from its own drawing code: approving records that version,
     so a theme whose look changes later needs approving again.
     The season due follows the California calendar; if it is not approved yet,
     the street keeps the most recent approved season before it (or its classic
     look when none is). The admin can also force one approved theme, or classic. */
  const ids = Object.keys(THEMES); // calendar order: fresh, spring, summer, autumn, christmas
  const hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
  ids.forEach((k) => {
    const t = THEMES[k];
    const src = Object.keys(t).sort().map((f) => f + ':' + (typeof t[f] === 'function' ? t[f].toString() : JSON.stringify(t[f]))).join('|');
    t.version = hash(src + (t.feature ? t.feature.toString() : ""));
  });
  // the season due on a California calendar day (YYYY-MM-DD)
  function dueOn(day) {
    const m = Number(String(day).slice(5, 7));
    return m <= 3 ? 'fresh' : m <= 6 ? 'spring' : m <= 9 ? 'summer' : m <= 11 ? 'autumn' : 'christmas';
  }
  function todayInCalifornia() {
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
    catch (e) { return new Date().toISOString().slice(0, 10); }
  }
  const approvedNow = (state, k) => Boolean(THEMES[k] && state && state.approved && state.approved[k] === THEMES[k].version);
  // -> { id: theme id or null (classic look), due, why }
  function resolve(state, day) {
    const due = dueOn(day || todayInCalifornia());
    const st = state || {};
    if (st.override === 'classic') return { id: null, due, why: 'override' };
    if (st.override && approvedNow(st, st.override)) return { id: st.override, due, why: 'override' };
    if (approvedNow(st, due)) return { id: due, due, why: 'due' };
    // not approved yet: the most recent approved season before it keeps showing (never Christmas)
    for (let k = 1; k < ids.length; k++) {
      const prev = ids[(ids.indexOf(due) - k + ids.length) % ids.length];
      if (prev === 'christmas') continue; // never Christmas outside December
      if (approvedNow(st, prev)) return { id: prev, due, why: 'kept' };
    }
    return { id: null, due, why: 'none' };
  }

  let preview = null; // ?season=<id>: a preview of one theme, whatever is approved
  try { const q = new URLSearchParams(location.search).get('season'); if (q && THEMES[q]) preview = q; } catch (e) { /* no preview */ }
  function use(id) {
    TH.SEASON = id ? THEMES[id] : null;
    if (id) document.documentElement.dataset.season = id;
    else delete document.documentElement.dataset.season;
  }
  TH.SEASONS = THEMES;
  TH.SEASON_IDS = ids;
  TH.seasonDue = dueOn;
  TH.seasonToday = todayInCalifornia;
  TH.resolveSeason = resolve;
  TH.seasonApproved = approvedNow;
  TH.SEASON_PREVIEW = preview;
  // called with the approval state from the API, before the street is drawn
  TH.applySeason = (state) => { if (!preview) use(resolve(state).id); };
  use(preview); // until the API answers: the classic look (or the preview)
})();
