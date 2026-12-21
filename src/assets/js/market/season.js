/*
 * Seasonal layer of the market (concept prototype).
 * One street, five interchangeable atmospheres. Only what is seasonal lives
 * here: sky and light, vegetation colours, the decoration along the Chalets'
 * eaves, planters at the Chalets' corners, lamp-post decorations and the
 * string lights. Architecture, Chalets, signs and shops never change.
 *
 * TH.SEASON is the theme in use. For now it is chosen with ?season=<id>
 * (preview only); without it the market keeps its current (December) look.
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

  /* ---------- the five themes ---------- */
  const THEMES = {
    /* January to March: fresh, light, minimal */
    fresh: {
      id: 'fresh', eaveLights: false, label: 'Fresh Village', months: 'January to March',
      sky: ['#5d9fd6', '#9cc8ea', '#d4e8f2', '#eef2e8'], grass: '#93ad6c', paving: '#d6cbb6', boards: '#a3835f',
      light: 'linear-gradient(180deg, rgba(235,244,252,.16), rgba(255,255,255,.05) 55%, transparent)',
      tree: { greens: ['#6f8a4e', '#82995a', '#97ab6a', '#5e7744'], strand: '#7d9459' },
      eaves: (canopy) => canopy ? '' : leafSwag(['#7d9a63', '#92ab75', '#6a8656', '#a5b98a'], 3, { stem: '#6d7f56', width: 2.4, lw: 3.6, lh: 1.8 }),
      planter: (seed) => box(64, 18, '#a88158', '#7b5a3c').replace(/^/, '') + tuft(32, 12, ['#5f7f4a', '#77955c', '#8aa96b'], seed, 54, 18, 6) + flowers(32, 10, ['#f4f1e8', '#ffffff'], seed + 1, 50, 5, 2.4),
      lamp: () => '',
      festoon: 'bulbs',
    },
    /* April to June: flowers, window boxes, soft pastels */
    spring: {
      id: 'spring', eaveLights: false, label: 'Spring Market', months: 'April to June',
      sky: ['#4a9ad8', '#8cc5ee', '#cfe7f5', '#f1f3e4'], grass: '#8fb35f', paving: '#d8ccb4', boards: '#a3835f',
      light: 'radial-gradient(120% 90% at 70% -10%, rgba(255,244,222,.16), transparent 65%)',
      tree: { greens: ['#6f9450', '#86a85e', '#9cbc72', '#5f8045'], strand: '#86a85e', blossom: ['#f1c3cf', '#f8dde4', '#fdf3f5'] },
      eaves: (canopy) => canopy ? '' : leafSwag(['#7da35e', '#93b673'], 7, { stem: '#6b8a52', width: 2.2, lw: 3.2, lh: 1.6 }) + blossoms(['#f0b8c8', '#fbe0e6', '#f6d48a', '#c9b6e4'], 7, 9, 2.5),
      planter: (seed) => box(64, 18, '#efe7d6', '#b7a283') + tuft(32, 12, ['#5f8a45', '#73a058'], seed, 56, 14, 5) + flowers(32, 12, ['#f0a7bb', '#f6d1dc', '#f2cf6e', '#c4b1e2', '#ffffff'], seed, 54, 11, 3),
      lamp: (seed) => basket(['#f0a7bb', '#f8d5de', '#ffffff', '#c4b1e2'], seed),
      festoon: 'bunting', bunting: ['#f3d0da', '#f4e7c2', '#cfe1c6', '#d6cdea', '#f7f1e6'],
    },
    /* July to September: California sun, terracotta, sage, olive */
    summer: {
      id: 'summer', eaveLights: false, label: 'California Summer Market', months: 'July to September',
      sky: ['#2e8fd6', '#73bdea', '#c6e6f3', '#f4ecd6'], grass: '#b3ad6a', paving: '#ddcdb0', boards: '#ab865c',
      light: 'radial-gradient(120% 100% at 85% -15%, rgba(255,206,120,.30), rgba(255,196,110,.10) 55%, transparent 85%)',
      tree: { greens: ['#7d8a5a', '#909c69', '#a2aa78', '#6d7a4f'], strand: '#8f9a68' },
      eaves: (canopy) => canopy ? '' : leafSwag(['#8e9c6c', '#a3ad80', '#7b8a5c'], 11, { stem: '#7a7d58', width: 2.2, lw: 4, lh: 1.6 }) + blossoms(['#c2467a', '#d65b8e'], 11, 5, 2.2),
      planter: (seed) => pot(18, 26, 28) + tuft(18, 34, ['#8a7fb8', '#9d93c6', '#7c71a8'], seed, 20, 14, 3.2) + tuft(18, 36, ['#8f9b6a'], seed + 2, 22, 6, 3)
        + pot(50, 30, 22, '#c27046', '#a3583a') + agave(50, 38),
      lamp: (seed) => basket(['#c2467a', '#d65b8e', '#e7849f'], seed, ['#7f8c5a', '#93a06b']),
      festoon: 'bulbs',
    },
    /* October and November: warm wood, foliage, pumpkins */
    autumn: {
      id: 'autumn', label: 'Autumn Village', months: 'October and November',
      sky: ['#4c8fca', '#93bfe0', '#e3d9c4', '#efd9b4'], grass: '#a3a067', paving: '#d3c3a6', boards: '#9a7550',
      light: 'radial-gradient(120% 100% at 80% -15%, rgba(255,170,90,.28), rgba(220,130,60,.12) 55%, rgba(160,90,40,.06))',
      tree: { greens: ['#b8743a', '#c9963f', '#8f6a32', '#7d7a44', '#a85a2e', '#6e7445'], strand: '#9a7a3c' },
      eaves: (canopy) => canopy ? '' : leafSwag(['#b4572a', '#cf7b31', '#a8432a', '#d9a043', '#8a6a35'], 5, { stem: '#6e4f2c', width: 2.6, lw: 4, lh: 2.4 }),
      planter: (seed) => box(64, 18, '#8e6a45', '#6b4a2e') + tuft(32, 12, ['#c86a2c', '#d98a38', '#b5482c', '#e0ad4a'], seed, 54, 18, 4.2)
        + pumpkin(10, 60, 22, '#c8692a') + pumpkin(56, 60, 16, '#e2c9a0'),
      lamp: () => sheaf(),
      festoon: 'bulbs',
    },
    /* December: the Christmas market as it is today */
    christmas: {
      id: 'christmas', label: 'Christmas Market', months: 'December',
      sky: ['#3f86c8', '#86b8e0', '#cfe2ee', '#eef0ea'], grass: '#7f9a62', paving: null, boards: null, light: 'linear-gradient(180deg, rgba(215,230,245,.12), transparent 60%)',
      tree: null,
      eaves: (canopy) => {
        if (canopy) return '';
        let s = `<path d="${SWAG}" stroke="#2f5a37" stroke-width="8" fill="none" stroke-linecap="round"/><path d="${SWAG}" stroke="#4a7a50" stroke-width="3" stroke-dasharray="3 4" fill="none"/>`;
        [22, 71, 120, 169, 218].forEach((x) => (s += `<path d="M${x - 7},114 l7,5 l7,-5 l-2,9 l-5,-4 l-5,4 Z" fill="#b5302a"/>`));
        return s;
      },
      planter: (seed) => pot(30, 30, 20, '#7a3a2c', '#5e2c22') + firTree(30, 42) ,
      lamp: () => wreath(),
      festoon: 'bulbs',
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

  const ids = Object.keys(THEMES);
  let id = 'christmas';
  try { const q = new URLSearchParams(location.search).get('season'); if (q && THEMES[q]) id = q; } catch (e) { /* keep the default */ }
  TH.SEASONS = THEMES;
  TH.SEASON = THEMES[id];
  TH.SEASON_IDS = ids;
  document.documentElement.dataset.season = id;
})();
