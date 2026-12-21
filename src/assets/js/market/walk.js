/*
 * Walk down Front Street: the street seen from a little above, without
 * perspective, like a village in a storybook game. The ground is seen from
 * above, the buildings and Chalets from the front (the same drawings as on the
 * street), and whatever stands lower on the screen is nearer and passes in
 * front. A small visitor walks along the street; the Chalet in front of them
 * lights up and can be visited.
 *
 * Everything moves sideways only (one 2D translation of the whole street), and
 * only the stretch of street on screen is kept in the page, so it stays light
 * on phones whatever the number of businesses.
 */
(function () {
  const TH = (window.TH = window.TH || {});
  const $ = (s, el = document) => el.querySelector(s);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* the street plan, in street units (a Chalet is 300 wide on a phone) */
  // the Chalets are drawn wider than tall here (a broad market stall); on a computer
  // they are also a little larger, so signs and products read well
  const WIDE = window.matchMedia('(min-width: 700px)').matches;
  const CKY = WIDE ? 1.14 : 1;          // the Chalets' height
  const CK = CKY * (WIDE ? 1.2 : 1.15); // their width
  const SP = WIDE ? 740 : 665;          // from one Chalet to the next
  const CW = 300 * CK, CH = 375 * CKY;  // a Chalet on the street
  const BACK = -150;              // where the old-town buildings stand
  const FS = 1.05;                // their drawings' scale: a little taller than a Chalet, as on the home page
  const TOPY = BACK - 490 * FS - 60;   // their roofs, and a strip of sky
  const STREET_TOP = -150, STREET_BOT = 520;
  const LANE = 210;               // where the visitor walks
  const FRONT = 610;              // lamps along the front edge
  const SPEED = 560;              // the visitor's walking speed, per second
  const NEAR = 150;               // close enough to a Chalet to visit it
  const TILE = 2048;              // the ground is laid in pieces this long

  TH.mountWalk = function mountWalk({ root, slots = [], onOpen = () => {}, onOpenFree = () => {}, onNear = () => {}, onStart = () => {} } = {}) {
    const stage = $('.walk-stage', root);
    if (!stage || !TH.SCENE_KIT || !TH.renderChalet) return null;
    const K = TH.SCENE_KIT;
    const { n, rect, circ, ell } = K;
    // the seasonal atmosphere (season.js): sky, ground colours and light
    const SEA = TH.SEASON || null;
    if (SEA && root.dataset.scene !== 'evening') {
      if (SEA.sky) SEA.sky.forEach((c, k) => root.style.setProperty(`--sky-${k + 1}`, c));
      if (SEA.grass) root.style.setProperty('--wk-grass', SEA.grass);
      if (SEA.paving) root.style.setProperty('--wk-paving', SEA.paving);
      if (SEA.boards) root.style.setProperty('--wk-boards', SEA.boards);
    }

    const defs = `<defs><pattern id="ent-planks" width="22" height="18" patternUnits="userSpaceOnUse"><rect width="1.5" height="18" fill="rgba(40,25,15,.25)"/></pattern>
      <pattern id="clap" width="40" height="10" patternUnits="userSpaceOnUse"><rect y="8.6" width="40" height="1.4" fill="rgba(40,25,15,.16)"/><rect y="0" width="40" height="1" fill="rgba(255,255,255,.10)"/></pattern>
      <pattern id="bricks" width="26" height="13" patternUnits="userSpaceOnUse"><rect y="5.8" width="26" height="1.2" fill="rgba(235,220,195,.35)"/><rect y="12" width="26" height="1.2" fill="rgba(235,220,195,.35)"/><rect x="0" y="0" width="1.2" height="6" fill="rgba(235,220,195,.35)"/><rect x="13" y="6.5" width="1.2" height="6" fill="rgba(235,220,195,.35)"/></pattern>
      <pattern id="shingle" width="12" height="8" patternUnits="userSpaceOnUse"><path d="M0,8 q6,-6 12,0" fill="none" stroke="rgba(0,0,0,.18)" stroke-width="1"/></pattern>
      <linearGradient id="porchShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e140c" stop-opacity=".38"/><stop offset="1" stop-color="#1e140c" stop-opacity="0"/></linearGradient>
      <radialGradient id="halo"><stop offset="0" stop-color="#ffd27a" stop-opacity=".75"/><stop offset=".35" stop-color="#ffb24a" stop-opacity=".25"/><stop offset="1" stop-color="#ff9a3a" stop-opacity="0"/></radialGradient></defs>`;
    const svg = (vb, body, extra = '') => `<svg viewBox="${vb}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" ${extra}>${defs}${body}</svg>`;
    const el = (tag, cls, style, html = '') => { const d = document.createElement(tag); d.className = cls; Object.assign(d.style, style); d.innerHTML = html; return d; };
    const at = (node, x, y, w, h, z) => Object.assign(node.style, { left: n(x) + 'px', top: n(y) + 'px', width: n(w) + 'px', height: n(h) + 'px', zIndex: String(Math.round(z + 3000)) });

    stage.innerHTML = '';
    const world = el('div', 'walk-world', {});
    stage.appendChild(world);
    if (SEA && SEA.light) { const lt = document.createElement('div'); lt.className = 'walk-season-light'; lt.style.background = SEA.light; stage.appendChild(lt); }

    /* ---------- the plan: every piece and where it stands ---------- */
    const items = [];       // { x0, x1, make }
    const chalets = [];     // { b, i, x, y }
    const count = Math.max(slots.length, 1);
    const FIRST = 0, LAST = (count - 1) * SP;
    const X0 = -1500, X1 = LAST + 1500;   // the street, end to end
    const STAGGER = [0, -22, 14];

    slots.forEach((b, i) => {
      const c = { b, i, x: i * SP, y: STAGGER[i % 3] };
      chalets.push(c);
      items.push({ x0: c.x - 260 * CK, x1: c.x + 260 * CK, make: () => makeChalet(c) });
      items.push({ x0: c.x - 200 * CK, x1: c.x - 60, make: () => makeCrate(c.x - 128 * CK, c.y + 112, b, i) });
      if (b) items.push({ x0: c.x + 60, x1: c.x + 200 * CK, make: () => makeCrate(c.x + 122 * CK, c.y + 100, b, i + 3) });
      // seasonal planters at the Chalet's front corners
      if (b && SEA && SEA.planter) [-1, 1].forEach((side) => items.push({ x0: c.x + side * CW / 2 - 60, x1: c.x + side * CW / 2 + 60, make: () => makePlanter(c.x + side * (CW / 2 - 14), c.y + 16, i * 2 + (side > 0 ? 1 : 0)) }));
    });
    // lamps between the Chalets (a pepper tree now and then), string lights from lamp to lamp
    for (let i = -1; i < count; i++) {
      const x = i * SP + SP / 2;
      const tree = i >= 0 && i % 3 === 1;
      // low planting only, so the old-town buildings stay in view: a lamp, and where a
      // tree once stood, a long wooden planter of low plants at its foot
      items.push({ x0: x - 330, x1: x + 330, make: () => makeLamp(x, 40) });
      const feat = SEA && SEA.feature && i >= 0 && i % 2 === 1;
      if (feat) items.push({ x0: x - 220, x1: x + 220, make: () => makeFeature(x, 72, i) });
      else if (tree) items.push({ x0: x - 200, x1: x + 200, make: () => makeBed(x, 66, i) });
      if (i < count - 1) items.push({ x0: x, x1: x + SP, make: () => makeFestoon(x, i) });
    }
    // seasonal pots lining the street: along the front edge, and beside the lamps between the Chalets
    if (SEA && SEA.pots) {
      for (let x = -SP; x <= LAST + SP; x += SP) items.push({ x0: x + SP * 0.2 - 90, x1: x + SP * 0.2 + 90, make: () => makePots(x + SP * 0.2, FRONT - 4, Math.round(x / SP) + 20) });
      for (let i = -1; i < count; i++) { if (SEA.feature && i >= 0 && i % 2 === 1) continue; const x = i * SP + SP / 2; items.push({ x0: x + 40, x1: x + 200, make: () => makePots(x + 110, 70, i + 50) }); }
    }
    // a wooden bench with iron sides now and then, between the Chalets
    if (SEA) for (let i = 0; i < count; i += 3) { if (SEA.feature && i % 2 === 1) continue; const x = i * SP + SP / 2 - 110; items.push({ x0: x - 80, x1: x + 80, make: () => makeBench(x, 66) }); }
    // lamps along the front edge
    for (let x = -SP; x <= LAST + SP; x += SP * 2) items.push({ x0: x - 80, x1: x + 80, make: () => makeLamp(x + SP * 0.75, FRONT) });
    // the old-town buildings along the back, one at a time
    const ROW = [['victorianGrey', 360], ['bank1914', 400], ['westernBalcony', 340], ['woodClock', 400], ['hotelTemecula', 520], ['tree', 140],
      ['mercantile', 380], ['theaterRow', 440], ['weltyStore', 360], ['falseFront', 260], ['machadoStore', 420], ['tree', 140]];
    for (let x = X0 - 400, k = 0; x < X1 + 400; k++) {
      const [type, w] = ROW[k % ROW.length];
      const x0 = x, seed = 5 + k;
      items.push({ x0, x1: x0 + w * FS, make: () => makeFacade(x0, type, w, seed) });
      x += w * FS;
    }
    // the ground, in pieces
    for (let x = X0 - 400; x < X1 + 400; x += TILE) items.push({ x0: x, x1: x + TILE, make: () => makeGround(x) });
    // signposts at both ends
    items.push({ x0: -900, x1: -500, make: () => makeSign(-700, 'Front Street', 'THE MAKERS OF SOUTHERN CALIFORNIA') });
    items.push({ x0: LAST + 500, x1: LAST + 900, make: () => makeSign(LAST + 700, 'End of Front Street', 'EVERY BUSINESS IS IN THE MARKETPLACE') });

    /* ---------- pieces ---------- */
    function makeChalet(c) {
      const k = CW / TH.CHALET.width, BW = TH.CHALET.box * k, BL = TH.CHALET.left * k;
      const art = (c.b ? TH.renderChalet(c.b) : TH.renderEmptyChalet()).replace(/^<svg /, '<svg preserveAspectRatio="none" ').replace(/^(<svg[^>]*>)/, `$1${roofTop(c.b)}`);
      const node = el('button', 'walk-chalet' + (c.b ? '' : ' walk-chalet--open'), {}, art);
      at(node, c.x - CW / 2 - BL, c.y - CH, BW, CH, c.y);
      node.type = 'button';
      node.tabIndex = -1;
      node.setAttribute('aria-hidden', 'true');
      const show = c.b && Array.isArray(c.b.showcase) ? c.b.showcase.filter((p) => p.thumb || p.url).slice(0, 4) : [];
      if (show.length) node.insertAdjacentHTML('beforeend', `<span class="chalet-show" aria-hidden="true">${show.map((p, j) => `<span class="cs-item${j ? '' : ' on'}"><img src="${esc(p.thumb || p.url)}" alt="" loading="lazy" decoding="async"><span class="cs-tag"><span class="cs-name">${esc(p.name)}</span>${p.price ? `<span class="cs-price">${esc(p.price)}</span>` : ''}</span></span>`).join('')}</span>`);
      node.addEventListener('click', (e) => { e.stopPropagation(); chooseChalet(c); });
      c.node = node;
      if (c === near) node.classList.add('is-near');
      return node;
    }
    /* The Chalet seen from a little above: its roof and side wall run on back,
       in the direction the drawing already uses for its side (drawn behind the
       front, in the Chalet's own drawing coordinates). */
    const poly = (pts, attrs) => `<polygon points="${pts.map(([x, y]) => n(x) + ',' + n(y)).join(' ')}" ${attrs}/>`;
    const along = (A, B, d, t) => [[A[0] + d[0] * t, A[1] + d[1] * t], [B[0] + d[0] * t, B[1] + d[1] * t]];
    function roofTop(b) {
      const canopy = b && b.roof === 'awning';
      const c = (b && b.colors) || ['#C8902E', '#F2E6CC', '#7C4A2A'];
      const DEPTH = 3; // three times the depth the front drawing suggests
      const wd = [32 * DEPTH, -11 * DEPTH];
      const d = canopy ? [30 * DEPTH, -10 * DEPTH] : [34 * DEPTH, -13 * DEPTH];
      const P = canopy ? [120, 34] : [120, 18], Lf = canopy ? [-2, 122] : [0, 121], Rt = canopy ? [242, 122] : [240, 121];
      let s = '';
      // the side wall of logs
      const w0 = [218, 112], w1 = [218, 290];
      s += poly([w0, [w0[0] + wd[0], w0[1] + wd[1]], [w1[0] + wd[0], w1[1] + wd[1]], w1], 'fill="#4f3420"');
      for (let y = 124; y < 290; y += 12) s += `<path d="M218,${y} l${n(wd[0])},${n(wd[1])}" stroke="rgba(0,0,0,.3)" stroke-width="1.6"/>`;
      // the two slopes of the roof, then the ridge
      const slope = (A, B, dark) => {
        let r = poly([A, B, [B[0] + d[0], B[1] + d[1]], [A[0] + d[0], A[1] + d[1]]], `fill="${canopy ? c[0] : dark ? '#4e3222' : '#74503a'}"`);
        const N = canopy ? 8 : 9;
        for (let k = 0; k < N; k++) {
          const [a0, b0] = along(A, B, d, k / N), [a1, b1] = along(A, B, d, (k + 1) / N);
          if (canopy) { if (k % 2) r += poly([a0, b0, b1, a1], `fill="${c[1]}"`); }
          else r += `<path d="M${n(a0[0])},${n(a0[1])} L${n(b0[0])},${n(b0[1])}" stroke="rgba(30,15,5,.35)" stroke-width="1.4"/>`;
        }
        if (dark) r += poly([A, B, [B[0] + d[0], B[1] + d[1]], [A[0] + d[0], A[1] + d[1]]], 'fill="#000" opacity=".16"');
        return r;
      };
      s += slope(P, Rt, true) + slope(Lf, P, false);
      s += `<path d="M${P[0]},${P[1]} l${n(d[0])},${n(d[1])}" stroke="#2e1c10" stroke-width="3" stroke-linecap="round"/>`;
      s += `<path d="M${Lf[0]},${Lf[1]} l${n(d[0])},${n(d[1])} L${n(P[0] + d[0])},${n(P[1] + d[1])} L${n(Rt[0] + d[0])},${n(Rt[1] + d[1])}" stroke="#2e1c10" stroke-width="1.5" fill="none"/>`;
      const flip = TH.chaletFacesLeft && TH.chaletFacesLeft(b) ? ' transform="matrix(-1 0 0 1 240 0)"' : '';
      return `<g${flip}${b ? '' : ' opacity=".7"'}>${s}</g>`;
    }
    /* A wooden crate on the paving, with jars and parcels in the shop's colours */
    function makeCrate(x, y, b, seed) {
      const c = (b && b.colors) || ['#C8902E', '#F2E6CC', '#7C4A2A'];
      const cols = [c[0], c[2], '#d9b98a', c[0], '#efe3c8'];
      let goods = '';
      if (b) for (let i = 0; i < 5; i++) {
        const gx = 12 + i * 15 + ((seed + i) % 3), gy = 30 - ((seed * 7 + i * 5) % 6);
        goods += (i + seed) % 2
          ? `<rect x="${gx - 6}" y="${gy - 14}" width="13" height="16" rx="2.5" fill="${cols[i]}" stroke="rgba(0,0,0,.25)"/><rect x="${gx - 6}" y="${gy - 17}" width="13" height="4" rx="1" fill="#6b4a32"/>`
          : `<rect x="${gx - 7}" y="${gy - 11}" width="15" height="12" rx="1.5" fill="${cols[i]}" stroke="rgba(0,0,0,.25)"/><path d="M${gx - 7},${gy - 6} h15" stroke="#8a6644" stroke-width="1.4"/>`;
      }
      const art = ell(52, 82, 52, 6, 'fill="rgba(30,20,10,.25)"') +
        poly([[0, 32], [80, 32], [100, 22], [20, 22]], 'fill="#3e2a1c"') + goods +
        poly([[80, 32], [100, 22], [100, 72], [80, 82]], 'fill="#8a5c34"') +
        rect(0, 32, 80, 50, 'fill="#b9854f"') +
        [44, 58, 70].map((yy) => `<path d="M0,${yy} h80" stroke="rgba(60,35,18,.45)" stroke-width="1.5"/>`).join('') +
        rect(0, 32, 80, 50, 'fill="none" stroke="#6b4428" stroke-width="2.5"') + rect(0, 32, 7, 50, 'fill="#9c6b3f"') + rect(73, 32, 7, 50, 'fill="#9c6b3f"');
      const g = el('div', 'walk-piece', {});
      at(g, x - 55, y - 92, 110, 92, y);
      g.innerHTML = `<div class="walk-art walk-crate">${svg('-4 0 108 92', art)}</div>`;
      return g;
    }
    function makePots(x, y, seed) {
      const g = el('div', 'walk-piece', {});
      at(g, x - 84, y - 108, 168, 112, y);
      g.innerHTML = `<div class="walk-art">${svg('-10 -10 160 100', SEA.pots(seed))}</div>`;
      return g;
    }
    function makeBench(x, y) {
      const IR = '#2f4a3c', WD = '#a5683a', WD2 = '#8a5430';
      let art = ell(60, 58, 62, 5, 'fill="rgba(30,20,10,.22)"');
      // backrest and seat slats, iron scroll sides
      art += rect(6, 6, 108, 7, `fill="${WD}"`) + rect(6, 16, 108, 7, `fill="${WD2}"`) + rect(2, 32, 116, 7, `fill="${WD}"`) + rect(4, 40, 112, 4, `fill="${WD2}"`);
      [8, 112].forEach((sx) => (art += `<path d="M${sx},4 v52 M${sx},34 q${sx < 60 ? -8 : 8},4 ${sx < 60 ? -6 : 6},12 M${sx - 3},56 h6" stroke="${IR}" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M${sx},10 q${sx < 60 ? -6 : 6},6 0,12" stroke="${IR}" stroke-width="2.4" fill="none"/>`));
      const g = el('div', 'walk-piece', {});
      at(g, x - 66, y - 70, 132, 72, y);
      g.innerHTML = `<div class="walk-art">${svg('-4 0 128 64', art)}</div>`;
      return g;
    }
    function makePlanter(x, y, seed) {
      const g = el('div', 'walk-piece', {});
      at(g, x - 68, y - 126, 136, 132, y);
      g.innerHTML = `<div class="walk-art">${svg('-8 -12 80 78', ell(32, 60, 36, 5, 'fill="rgba(30,20,10,.22)"') + SEA.planter(seed + 1))}</div>`;
      return g;
    }
    function makeFeature(x, y, seed) {
      // the season's centrepiece between two Chalets (a Christmas tree, citrus trees, a flower cart...)
      const g = el('div', 'walk-piece', {});
      at(g, x - 165, y - 330, 330, 334, y);
      g.innerHTML = `<div class="walk-art">${svg('0 0 300 304', SEA.feature(seed + 3))}</div>`;
      return g;
    }
    function makeBed(x, y, seed) {
      // a long low planter box: rosemary, lavender, small round shrubs and a few flowers
      let q = (300 + seed) * 9301 + 49297; const r = () => ((q = (q * 9301 + 49297) % 233280) / 233280);
      const bloom = (SEA && SEA.bed) || ['#f4f0e6', '#9d93c6', '#f4f0e6'];
      let art = ell(150, 70, 150, 7, 'fill="rgba(30,20,10,.22)"');
      let plants = '';
      for (let k = 0; k < 9; k++) {
        const cx = 18 + k * 33 + (r() - 0.5) * 8;
        if (k % 3 === 1) plants += circ(cx, 30, 19, 'fill="#4f6a3c"') + circ(cx + 8, 34, 13, 'fill="#5c7a46"') + ell(cx - 6, 22, 7, 4, 'fill="rgba(255,255,255,.12)"');
        else {
          for (let j = 0; j < 14; j++) plants += `<path d="M${n(cx + (r() - 0.5) * 26)},44 q${n((r() - 0.5) * 10)},-12 ${n((r() - 0.5) * 18)},-${n(20 + r() * 16)}" stroke="${j % 2 ? '#6f8a5a' : '#86a06e'}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`;
          for (let j = 0; j < 7; j++) plants += circ(cx + (r() - 0.5) * 28, 14 + r() * 18, 2.8, `fill="${bloom[(k + j) % bloom.length]}"`);
        }
      }
      art += plants + rect(0, 40, 300, 26, 'fill="#9c6b3f"') + rect(0, 40, 300, 5, 'fill="#7b5230"') + [75, 150, 225].map((bx) => `<path d="M${bx},45 v21" stroke="rgba(60,35,18,.35)" stroke-width="2"/>`).join('') + rect(0, 40, 300, 26, 'fill="none" stroke="#6b4428" stroke-width="2.5"');
      const g = el('div', 'walk-piece', {});
      at(g, x - 150, y - 72, 300, 76, y);
      g.innerHTML = `<div class="walk-art">${svg('0 0 300 74', art)}</div>`;
      return g;
    }
    function makeLamp(x, y) {
      K.resetLights();
      const lamp = K.twinLamp(60, 430, 60);
      const g = el('div', 'walk-piece', {});
      at(g, x - 78, y - 559, 156, 559, y);
      g.innerHTML = `<div class="walk-art">${svg('0 0 120 430', ell(60, 428, 34, 7, 'fill="rgba(30,20,10,.25)"') + lamp + (SEA && SEA.lamp ? SEA.lamp(Math.round(x) % 97) : ''))}</div><div class="walk-glow">${svg('0 0 120 430', K.lights())}</div>`;
      return g;
    }
    function makeTree(x, y, i) {
      const g = el('div', 'walk-piece', {});
      at(g, x - 323, y - 619, 646, 619, y);
      g.innerHTML = `<div class="walk-art">${svg('-40 110 380 364', ell(150, 470, 120, 12, 'fill="rgba(30,20,10,.2)"') + `<g class="ent-sway">${K.tree(0, 300, 40 + i * 7, { top: 150 })}</g>`)}</div>`;
      return g;
    }
    function makeFestoon(x, i) {
      // from one lamp head to the next, above the Chalets
      const sag = 54 + (i % 3) * 14, W = SP, H = 130;
      let cord = `<path d="M0,10 Q${W / 2},${10 + 2 * sag} ${W},10" stroke="#2d2a26" stroke-width="2.4" fill="none"/>`, glow = '';
      const bunting = SEA && SEA.festoon === 'bunting';
      if (bunting) for (let j = 0; j < 22; j++) {
        // small cotton flags in soft colours instead of bulbs
        const t0 = (j + 0.2) / 22, t1 = (j + 0.8) / 22, tm = (t0 + t1) / 2;
        const yq = (t) => (1 - t) * (1 - t) * 10 + 2 * t * (1 - t) * (10 + 2 * sag) + t * t * 10;
        cord += `<path d="M${n(t0 * W)},${n(yq(t0) + 1)} L${n(t1 * W)},${n(yq(t1) + 1)} L${n(tm * W)},${n(yq(tm) + 20)} Z" fill="${SEA.bunting[j % SEA.bunting.length]}" stroke="rgba(60,45,30,.25)" stroke-width=".8"/>`;
      }
      if (!bunting) for (let j = 1; j < 9; j++) {
        const t = j / 9, bx = t * W, by = (1 - t) * (1 - t) * 10 + 2 * t * (1 - t) * (10 + 2 * sag) + t * t * 10;
        cord += `<path d="M${n(bx)},${n(by)} v7" stroke="#2d2a26" stroke-width="1.6"/>` + ell(bx, by + 13, 5, 7, 'class="bulb"');
        glow += circ(bx, by + 13, 24, 'fill="url(#halo)"') + ell(bx, by + 13, 4.6, 6.5, 'fill="#fff1c9"');
      }
      const g = el('div', 'walk-piece', {});
      at(g, x, 40 - 528, W, H, 200);
      g.innerHTML = `<div class="walk-art">${svg(`0 0 ${W} ${H}`, cord)}</div><div class="walk-glow">${svg(`0 0 ${W} ${H}`, glow)}</div>`;
      return g;
    }
    function makeFacade(x0, type, w, seed) {
      K.resetLights();
      const body = (type === 'tree' ? '' : K[type](0, w, { color: '#d8cdb6', parapet: 'peak' })) +
        rect(0, K.BASE, w, 20, 'fill="#9c7c5a"') + rect(0, K.BASE, w, 20, 'fill="url(#ent-planks)"');
      const lights = K.lights();
      const g = el('div', 'walk-piece', {});
      at(g, x0, BACK - 490 * FS, w * FS, 490 * FS, BACK - 400);
      g.innerHTML = `<div class="walk-art">${svg(`0 0 ${w} 490`, body)}</div>` + (lights ? `<div class="walk-glow">${svg(`0 0 ${w} 490`, lights)}</div>` : '');
      return g;
    }
    function makeGround(x) {
      const g = el('div', 'walk-ground', {});
      at(g, x, BACK - 30, TILE + 1, 1500, -2000);
      g.innerHTML = `<div class="wg-boards" style="top:0;height:${STREET_TOP - BACK + 30}px"></div>` +
        `<div class="wg-paving" style="top:${STREET_TOP - BACK + 30}px;height:${STREET_BOT - STREET_TOP}px"></div>` +
        (TH.SEASON && TH.SEASON.dapple ? `<div class="wg-dapple" style="top:${STREET_TOP - BACK + 30}px;height:${STREET_BOT - STREET_TOP}px;opacity:${TH.SEASON.dapple}"></div>` : '') +
        `<div class="wg-curb" style="top:${STREET_BOT - BACK + 30}px;height:22px"></div>` +
        `<div class="wg-boards wg-boards--front" style="top:${STREET_BOT - BACK + 52}px;height:120px"></div>` +
        `<div class="wg-grass" style="top:${STREET_BOT - BACK + 172}px;bottom:0"></div>`;
      return g;
    }
    function makeSign(x, title, small) {
      const sign = `${ell(150, 264, 40, 5, 'fill="rgba(30,20,10,.25)"')}${rect(146, 0, 8, 266, 'fill="#5e4430"')}${rect(0, 20, 300, 80, 'rx="4" fill="#c9a77c"')}${rect(6, 26, 288, 68, 'rx="3" fill="#efe3c8"')}` +
        `<text x="150" y="58" text-anchor="middle" class="sign-paint" font-size="${title.length > 14 ? 19 : 24}" fill="#3b2f25">${esc(title)}</text>` +
        `<text x="150" y="80" text-anchor="middle" class="sign-small" font-size="9" fill="#6b4a32" letter-spacing="1.4">${esc(small)}</text>`;
      const g = el('div', 'walk-piece', {});
      at(g, x - 200, 120 - 355, 400, 355, 120);
      g.innerHTML = `<div class="walk-art">${svg('0 0 300 266', sign)}</div>`;
      return g;
    }

    /* ---------- people: the visitor and a few strollers ---------- */
    const C = TH.crowdKit;
    const person = (type, r, P) => {
      const shape = C.makeGroup(type, r);
      const w = (shape.maxX - shape.minX) * P, h = (shape.bottom - shape.top) * P;
      const node = el('div', 'walk-person walker', {},
        `<svg viewBox="${shape.minX} ${shape.top} ${shape.maxX - shape.minX} ${shape.bottom - shape.top}" preserveAspectRatio="none" aria-hidden="true" focusable="false"><g class="figure">${shape.svg}</g></svg>`);
      node.style.width = n(w) + 'px'; node.style.height = n(h) + 'px';
      world.appendChild(node);
      return { node, w, h };
    };
    const me = { x: -560, target: null, dir: 1, moving: false };
    if (C) {
      const p = person('single', C.rng(9), 1.15);
      Object.assign(me, p);
      me.node.classList.add('walk-me');
      me.node.insertAdjacentHTML('afterbegin', '<span class="walk-me-ring" aria-hidden="true"></span>');
    }
    const people = [];
    if (C && !reduceMotion.matches) {
      const r = C.rng(271);
      ['couple', 'family', 'single', 'grand', 'dog', 'couple', 'single'].forEach((type, i) => {
        const p = person(type, r, 1.1);
        p.node.classList.add('walking');
        const g = Object.assign(p, { x: -1200 + i * 520 + r() * 300, y: 70 + ((i * 67) % 400), v: (r() < 0.5 ? -1 : 1) * (38 + r() * 30), r });
        if (Math.abs(g.y - LANE) < 30) g.y += 60;
        people.push(g);
      });
    }

    // the sponsor's ad carriers, as on the street: the man with the sign and the
    // kid with the balloon (links marked SPONSOR, opening the sponsor's site)
    const sp = TH.SPONSORS && TH.SPONSORS[0];
    if (C && C.signJuggler && sp) {
      ['sign', 'balloon'].forEach((kind, i) => {
        const shape = kind === 'sign' ? C.signJuggler(sp, 900 + i) : C.balloonKid(sp, 900 + i);
        // drawn larger than the strollers, so the ad can be read and clicked
        const P = 1.75, w = (shape.maxX - shape.minX) * P, h = (shape.bottom - shape.top) * P;
        const a = document.createElement('a');
        a.className = `walk-person walker walker--ad ad--${kind}` + (reduceMotion.matches ? '' : ' walking');
        a.href = sp.url; a.target = '_blank'; a.rel = 'sponsored noopener';
        a.setAttribute('aria-label', `Sponsor: ${sp.name}, ${sp.label} (opens in a new tab)`);
        a.innerHTML = `<svg viewBox="${shape.minX} ${shape.top} ${shape.maxX - shape.minX} ${shape.bottom - shape.top}" preserveAspectRatio="none" aria-hidden="true" focusable="false"><g class="figure">${shape.svg}</g></svg>`;
        a.style.width = n(w) + 'px'; a.style.height = n(h) + 'px';
        world.appendChild(a);
        people.push({ node: a, w, h, x: kind === 'sign' ? 380 : 1500, y: kind === 'sign' ? 420 : 340, v: reduceMotion.matches ? 0 : kind === 'sign' ? 42 : -50, speed: kind === 'sign' ? 42 : 50, ad: true, r: C.rng(60 + i) });
      });
    }

    /* ---------- the view: scale and camera ---------- */
    // the whole height, from the roofs to the visitor, fits above the card and buttons;
    // any extra room goes to the street in front
    let s = 0.5, viewW = 2000, camX = 0, camY = TOPY;
    function fit() {
      const W = root.clientWidth, H = root.clientHeight;
      if (!W || !H) return;
      const reserve = H > W ? 250 : H < 500 ? 150 : 190;
      s = Math.min(1, W / 900, (H - reserve - 10) / (LANE + 25 - TOPY));
      viewW = W / s;
      camY = TOPY - 10 / s;
      zoom = 1; tx = 0; ty = 0;
      if (zoomBtn) zoomBtn.hidden = true;
      root.classList.remove('is-zoomed');
      place(true);
    }

    /* ---------- keeping only what is on screen ---------- */
    const mounted = new Map();
    function cull() {
      const lo = camX - viewW * 0.6, hi = camX + viewW * 1.6;
      for (const it of items) {
        const want = it.x1 > lo && it.x0 < hi;
        const has = mounted.get(it);
        if (want && !has) { const node = it.make(); world.appendChild(node); mounted.set(it, node); }
        else if (!want && has) { has.remove(); mounted.delete(it); }
      }
      for (const c of chalets) if (c.node && !c.node.isConnected) c.node = null;
    }

    /* ---------- the visitor and the Chalets ---------- */
    let near = null, entered = false;
    function nearest() {
      let best = null, bd = NEAR;
      for (const c of chalets) { const d = Math.abs(c.x - me.x); if (d < bd) { bd = d; best = c; } }
      return best;
    }
    function setNear(c) {
      if (c === near) return;
      if (near && near.node) near.node.classList.remove('is-near');
      near = c;
      if (near && near.node) near.node.classList.add('is-near');
      onNear(near ? { b: near.b, side: 0, index: near.i } : null);
    }
    function chooseChalet(c) {
      if (!entered) { start(); return; }
      if (c === near && Math.abs(c.x - me.x) < 40) { c.b ? enterChalet(c) : onOpenFree(); return; }
      walkTo(c.x);
    }
    function walkTo(x) { me.target = Math.min(LAST + 300, Math.max(-560, x)); }
    function stepChalet(dir) {
      const here = me.target == null ? me.x : me.target;
      const next = dir > 0 ? chalets.find((c) => c.x > here + 20) : chalets.slice().reverse().find((c) => c.x < here - 20);
      if (next) walkTo(next.x);
    }
    function start() {
      if (entered) return;
      onStart();
    }

    /* ---------- moving: keys, taps, swipes, buttons ---------- */
    const keys = new Set();
    let moveFrom = 0; // where the visitor stood when a key or button started walking
    let hold = 0, holdT = 0;
    const typing = (t) => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || document.querySelector('dialog[open]')) return;
      const k = e.key.toLowerCase();
      const move = ['arrowleft', 'arrowright', 'a', 'd'].includes(k), up = ['arrowup', 'w'].includes(k);
      if (!move && !up && k !== 'enter') return;
      if (!entered) { if (move || up) { e.preventDefault(); start(); } return; }
      if (move) {
        e.preventDefault();
        if (!keys.size) moveFrom = me.target == null ? me.x : me.target;
        keys.add(k); me.target = null;
      }
      else if (up) { e.preventDefault(); if (near) chooseChalet(near); }
      else if (k === 'enter' && near && (e.target === document.body || e.target === root)) { e.preventDefault(); chooseChalet(near); }
    });
    document.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => { keys.clear(); hold = 0; });

    /* Zoom, like on a photo: pinch on a phone, Ctrl + scroll (or a trackpad pinch)
       on a computer. The street keeps following the visitor underneath; zoomed
       in, one finger moves around the picture instead of walking. */
    const ZMAX = 3.5;
    let zoom = 1, tx = 0, ty = 0, sharpT = 0;
    const zoomBtn = $('.walk-zoom-out', root);
    function clampPan() {
      const W = root.clientWidth, H = root.clientHeight;
      tx = Math.min(0, Math.max(W - W * zoom, tx));
      ty = Math.min(0, Math.max(H - H * zoom, ty));
    }
    function zoomAt(cx, cy, z) {
      const qx = (cx - tx) / zoom, qy = (cy - ty) / zoom;
      zoom = Math.min(ZMAX, Math.max(1, z));
      tx = cx - qx * zoom; ty = cy - qy * zoom;
      if (zoom < 1.02) { zoom = 1; tx = 0; ty = 0; }
      clampPan();
      if (zoomBtn) zoomBtn.hidden = zoom === 1;
      root.classList.toggle('is-zoomed', zoom > 1);
      place(false, true);
      // once the fingers rest, draw the picture again at the new size, sharp
      clearTimeout(sharpT);
      sharpT = setTimeout(() => { world.style.willChange = 'auto'; requestAnimationFrame(() => { world.style.willChange = ''; }); }, 180);
    }
    if (zoomBtn) zoomBtn.addEventListener('click', () => zoomAt(0, 0, 1));
    root.addEventListener('wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, zoom * Math.exp(-e.deltaY * 0.01));
    }, { passive: false });

    const fingers = new Map();
    let drag = null, pan = null, pinch = null;
    const mid = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };
    root.addEventListener('pointerdown', (e) => {
      if (e.button > 0 || e.target.closest('.walk-ui')) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size === 2) {
        // a second finger: pinch, and forget the swipe
        drag = null; pan = null;
        const m = mid();
        pinch = { d: m.d, z: zoom, x: m.x, y: m.y };
        return;
      }
      if (fingers.size > 2 || pinch) return;
      if (zoom > 1) { pan = { x: e.clientX, y: e.clientY, tx, ty, id: e.pointerId, moved: false }; return; }
      const from = me.target == null ? me.x : me.target;
      const at0 = chalets.reduce((a, c) => (Math.abs(c.x - from) < Math.abs(a.x - from) ? c : a), chalets[0]);
      drag = { x: e.clientX, lastX: e.clientX, me: me.x, from: at0 ? at0.i : 0, id: e.pointerId, moved: false, holding: false };
      // a finger (or the mouse) held still on the street: walk that way, faster and faster
      if (entered && !e.target.closest('.walk-chalet, .walker--ad')) {
        const d = drag;
        d.timer = setTimeout(() => {
          if (drag !== d || d.moved) return;
          const meScreen = shown.x + me.x * shown.k;
          d.holding = true;
          d.dir = e.clientX >= meScreen ? 1 : -1;
          moveFrom = me.target == null ? me.x : me.target;
          me.target = null;
          hold = d.dir;
          try { root.setPointerCapture(d.id); } catch (err) { /* fine */ }
        }, 380);
      }
    });
    root.addEventListener('pointermove', (e) => {
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch) {
        if (fingers.size < 2) return;
        const m = mid();
        // keep the spot between the fingers under the fingers, and follow them
        tx += m.x - pinch.x; ty += m.y - pinch.y; pinch.x = m.x; pinch.y = m.y;
        zoomAt(m.x, m.y, pinch.z * (m.d / pinch.d));
        root.dataset.justDragged = '1';
        return;
      }
      if (pan && e.pointerId === pan.id) {
        const dx = e.clientX - pan.x, dy = e.clientY - pan.y;
        if (!pan.moved && Math.hypot(dx, dy) < 8) return;
        pan.moved = true;
        tx = pan.tx + dx; ty = pan.ty + dy; clampPan(); place(false, true);
        return;
      }
      if (!drag || e.pointerId !== drag.id || !entered || drag.holding) return;
      const dx = e.clientX - drag.x;
      drag.lastX = e.clientX;
      if (!drag.moved && Math.abs(dx) < 10) return;
      clearTimeout(drag.timer);
      if (!drag.moved) { drag.moved = true; try { root.setPointerCapture(e.pointerId); } catch (err) { /* fine */ } }
      // the street follows the finger: swiping left walks to the right
      me.target = Math.min(LAST + 300, Math.max(-560, drag.me - dx / s));
    });
    const quietClick = () => { root.dataset.justDragged = '1'; setTimeout(() => delete root.dataset.justDragged, 80); };
    const endDrag = (e) => {
      fingers.delete(e.pointerId);
      if (pinch) { if (fingers.size === 0) { pinch = null; quietClick(); } return; }
      if (pan) { if (e.pointerId === pan.id) { if (pan.moved) quietClick(); pan = null; } return; }
      if (!drag || e.pointerId !== drag.id) return;
      clearTimeout(drag.timer);
      if (drag.holding) { hold = 0; snap(drag.dir); quietClick(); drag = null; return; }
      if (drag.moved) {
        quietClick();
        // a swipe always ends in front of the next Chalet (a long one can go further)
        const dx = (drag.lastX - drag.x) / s;
        const steps = Math.max(1, Math.round(Math.abs(dx) / SP));
        const i = Math.min(chalets.length - 1, Math.max(0, drag.from + (dx < 0 ? steps : -steps)));
        if (chalets[i]) me.target = chalets[i].x;
      }
      drag = null;
    };
    root.addEventListener('pointerup', endDrag);
    root.addEventListener('pointercancel', endDrag);
    root.addEventListener('click', (e) => {
      if (root.dataset.justDragged) { e.stopPropagation(); return; }
      if (e.target.closest('.walk-ui, .walk-chalet, .walker--ad') || !entered) return;
      // a click on the street: on to the next Chalet on that side
      const x = camX + (e.clientX - tx) / zoom / s;
      const here = me.target == null ? me.x : me.target;
      if (Math.abs(x - here) > 20) stepChalet(x > here ? 1 : -1);
    }, true);
    const holdBtn = (btn, dir) => {
      if (!btn) return;
      let timer = 0;
      // a click goes to the next Chalet; holding the button walks, then stops
      // at the next Chalet ahead
      const on = (e) => {
        e.preventDefault();
        if (!entered) { start(); return; }
        clearTimeout(timer);
        timer = setTimeout(() => { timer = 0; moveFrom = me.target == null ? me.x : me.target; hold = dir; me.target = null; }, 280);
      };
      const off = () => {
        if (timer) { clearTimeout(timer); timer = 0; stepChalet(dir); return; }
        if (!hold) return;
        hold = 0; snap(dir);
      };
      btn.addEventListener('pointerdown', on);
      btn.addEventListener('pointerup', off);
      ['pointerleave', 'pointercancel'].forEach((t) => btn.addEventListener(t, () => { if (timer) { clearTimeout(timer); timer = 0; } else off(); }));
      btn.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); stepChalet(dir); } });
      btn.addEventListener('click', (e) => { if (e.detail === 0) stepChalet(dir); });
    };
    holdBtn($('.walk-fwd', root), 1);
    holdBtn($('.walk-back', root), -1);
    // after walking with a key or a held button, finish in front of the next
    // Chalet ahead: never back where the walk started, never between two
    function snap(dir) {
      let c = dir > 0 ? chalets.find((q) => q.x > moveFrom + 20 && q.x >= me.x - 30)
        : dir < 0 ? chalets.slice().reverse().find((q) => q.x < moveFrom - 20 && q.x <= me.x + 30) : null;
      if (!c) c = chalets.reduce((a, q) => (Math.abs(q.x - me.x) < Math.abs(a.x - me.x) ? q : a), chalets[0]);
      if (c) me.target = c.x;
    }

    /* ---------- at the counter: standing still in front of a Chalet for a moment,
       the view leans in towards it and its products are set out on the counter,
       each with its price tag; a tap on one shows it big. Walking on steps back.
       ---------- through the door: "Visit Chalet" walks in through the opening
       before the inside appears, and leaving comes back out to the same spot. */
    const LEAN_WAIT = 1100;
    let still = 0, leanFor = null, lean = 0, leanTo = 0, leanK = 1;
    let dive = 0, diveTo = 0, diveFor = null, diveDone = null, diveAt = null;
    const door = el('div', 'walk-door', {}, '');
    root.appendChild(door);
    const peek = el('div', 'walk-peek walk-ui', {}, '');
    peek.hidden = true;
    root.appendChild(peek);
    const counterItems = (b) => {
      const out = [];
      (Array.isArray(b.showcase) ? b.showcase : []).forEach((p) => { if (p.thumb || p.url) out.push({ src: p.url || p.thumb, thumb: p.thumb || p.url, name: p.name || '', price: p.price || '' }); });
      if (out.length < 2) (Array.isArray(b.photos) ? b.photos : []).forEach((p) => { if (p && p.url && !out.some((o) => o.src === p.url)) out.push({ src: p.url, thumb: p.url, name: '', price: '' }); });
      return out.slice(0, 4);
    };
    function setCounter(c) {
      if (!c || !c.node || c.node.querySelector('.chalet-counter')) return;
      const items = counterItems(c.b);
      if (!items.length) return;
      const box = el('span', 'chalet-counter', {}, items.map((it, j) => `<span class="cc-item" data-i="${j}" style="--d:${j * 90}ms;--r:${[-2.5, 1.5, -1, 2][j]}deg"><span class="cc-photo"><img src="${esc(it.thumb)}" alt="" decoding="async"></span>${it.price ? `<span class="cc-tag">${esc(it.price)}</span>` : ''}</span>`).join(''));
      box.dataset.n = String(items.length);
      box._items = items;
      box.addEventListener('click', (e) => {
        const t = e.target.closest('.cc-item');
        e.stopPropagation();
        if (t) showPeek(c, items, Number(t.dataset.i));
        else chooseChalet(c);
      });
      c.node.appendChild(box);
      void box.offsetWidth;
      c.node.classList.add('is-counter');
    }
    function clearCounter(c) {
      if (!c || !c.node) return;
      c.node.classList.remove('is-counter');
      const box = c.node.querySelector('.chalet-counter');
      if (box) box.remove();
    }
    function showPeek(c, items, i) {
      const it = items[i];
      if (!it) return;
      peek.innerHTML = `<div class="wp-card" role="dialog" aria-label="${esc(it.name || c.b.name)}">
          <button type="button" class="wp-close" aria-label="Close">×</button>
          <div class="wp-img"><img src="${esc(it.src)}" alt="${esc(it.name)}" decoding="async"></div>
          <div class="wp-cap"><span class="wp-name">${esc(it.name || c.b.name)}</span>${it.price ? `<span class="wp-price">${esc(it.price)}</span>` : ''}</div>
          ${items.length > 1 ? `<div class="wp-nav"><button type="button" class="wp-prev" aria-label="Previous product">‹</button><span>${i + 1} / ${items.length}</span><button type="button" class="wp-next" aria-label="Next product">›</button></div>` : ''}
          <button type="button" class="btn wp-visit">Visit Chalet <span aria-hidden="true">→</span></button>
        </div>`;
      peek.hidden = false;
      peek._for = c;
      $('.wp-close', peek).addEventListener('click', hidePeek);
      $('.wp-visit', peek).addEventListener('click', () => { hidePeek(); chooseChalet(c); });
      const prev = $('.wp-prev', peek), next = $('.wp-next', peek);
      if (prev) prev.addEventListener('click', () => showPeek(c, items, (i - 1 + items.length) % items.length));
      if (next) next.addEventListener('click', () => showPeek(c, items, (i + 1) % items.length));
      $('.wp-visit', peek).focus({ preventScroll: true });
    }
    function hidePeek() { if (!peek.hidden) { peek.hidden = true; peek.innerHTML = ''; peek._for = null; } }
    peek.addEventListener('click', (e) => { if (e.target === peek) hidePeek(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !peek.hidden) { e.preventDefault(); hidePeek(); } });

    // how far to lean in: the Chalet about as big as the room above the card allows
    function leanScale() {
      const W = root.clientWidth, H = root.clientHeight;
      const reserve = H > W ? 250 : H < 500 ? 150 : 190;
      const bw = (TH.CHALET.box / TH.CHALET.width) * CW * s, bh = CH * 0.92 * s;
      return Math.max(1, Math.min(2.4, (W * 0.9) / bw, (H - reserve - 70) / bh));
    }
    function counter(now, moving) {
      if (diveTo || dive) return;
      const calm = entered && near && near.b && !moving && me.target == null && !hold && !keys.size && zoom === 1 && !document.querySelector('dialog[open]');
      if (!calm) {
        still = 0;
        if (leanFor && (moving || near !== leanFor || zoom !== 1)) { hidePeek(); clearCounter(leanFor); leanFor = null; leanTo = 0; }
        return;
      }
      if (leanFor && near !== leanFor) { hidePeek(); clearCounter(leanFor); leanFor = null; leanTo = 0; still = 0; } // jumped to another Chalet
      if (!still) still = now;
      if (!leanFor && now - still > LEAN_WAIT && counterItems(near.b).length) {
        leanFor = near; leanK = leanScale(); leanTo = 1;
      }
      if (leanFor && leanFor.node && !leanFor.node.querySelector('.chalet-counter') && lean > 0.35) setCounter(leanFor);
    }
    // walking in: the view dives into the Chalet's opening, then the inside opens
    function enterChalet(c) {
      if (reduceMotion.matches || diveTo) { onOpen(c.b); return; }
      hidePeek();
      me.target = null; keys.clear(); hold = 0;
      if (leanFor !== c) { if (leanFor) clearCounter(leanFor); leanFor = c; leanK = leanScale(); }
      leanTo = 1;
      diveFor = c; diveTo = 1;
      diveDone = () => onOpen(c.b);
    }
    function leaveChalet() {
      if (!diveFor) return;
      diveTo = 0; diveDone = null;
    }
    function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
    function moveCamera(dt, now) {
      const quick = reduceMotion.matches;
      lean = quick ? leanTo : lean + (leanTo - lean) * Math.min(1, dt * 3.2);
      if (Math.abs(lean - leanTo) < 0.002) lean = leanTo;
      if (dive !== diveTo) {
        // by the clock, not by frames, so a slow frame never drags the door out
        if (!diveAt || diveAt.to !== diveTo) diveAt = { to: diveTo, t: now, from: dive };
        const span = Math.abs(diveTo - diveAt.from) * (diveTo ? 800 : 700);
        const u = span ? Math.min(1, (now - diveAt.t) / span) : 1;
        dive = diveAt.from + (diveTo - diveAt.from) * u;
        if (u === 1) diveAt = null;
        if (dive === 1 && diveDone) { const f = diveDone; diveDone = null; f(); }
        if (dive === 0 && !diveTo) diveFor = null;
      }
      door.style.opacity = dive ? String(Math.min(1, Math.max(0, (dive - 0.25) / 0.6))) : "";
      door.classList.toggle('on', dive > 0);
    }

    /* ---------- the loop ---------- */
    let lastT = performance.now(), frame = 0, wasKey = false, adRound = 0;
    const shown = { k: 1, x: 0 }; // the street's scale and offset on screen, as last drawn
    function place(force, still) {
      const want = Math.min(X1 - viewW, Math.max(X0, me.x - viewW * 0.45));
      if (!still) camX = force ? want : camX + (want - camX) * 0.12;
      if (Math.abs(want - camX) < 0.5) camX = want;
      let k = s * zoom, TX = tx - camX * k, TY = ty - camY * k;
      // leaning in towards a Chalet (and diving through its opening): scale about the
      // Chalet's window, which moves to the middle of the room above the card
      const c = leanFor || diveFor;
      if (c && (lean > 0 || dive > 0) && zoom === 1) {
        const W = root.clientWidth, H = root.clientHeight;
        const reserve = H > W ? 250 : H < 500 ? 150 : 190;
        const e = ease(Math.min(1, lean)), d = ease(dive);
        const L = (1 + (leanK - 1) * e) * (1 + 1.4 * d * d);
        const fx = c.x, fy = c.y - CH * (0.36 - 0.04 * d);
        const f0x = TX + fx * k, f0y = TY + fy * k;
        const hNode = CH * 0.92 * s * leanK;
        const ftx = W / 2, fty = 56 + Math.max(0, (H - reserve - 56 - hNode) / 2) + hNode * 0.62;
        const t = Math.max(e, d);
        const fcx = f0x + (ftx - f0x) * t, fcy = f0y + (fty - f0y) * t + (H * 0.45 - fty) * d;
        k *= L; TX = fcx - fx * k; TY = fcy - fy * k;
      }
      shown.k = k; shown.x = TX;
      world.style.transform = `translate3d(${n(TX)}px,${n(TY)}px,0) scale(${n(k * 10000) / 10000})`;
      if (force) cull();
    }
    function tick(now) {
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      if (dive || diveTo) { keys.clear(); hold = 0; me.target = null; } // stepping in or out: stand still
      const key = keys.has('arrowright') || keys.has('d') ? 1 : keys.has('arrowleft') || keys.has('a') ? -1 : hold;
      let v = 0;
      if (!(entered && key)) holdT = 0;
      if (entered && key) {
        // holding on: off at a walk, then faster and faster, like a scroll bar
        if (!holdT) holdT = now;
        v = key * SPEED * Math.min(6, 1 + ((now - holdT) / 1000) * 3);
      } else if (me.target != null) {
        const diff = me.target - me.x;
        const sp = Math.max(SPEED, Math.abs(diff) * 2.2);
        if (Math.abs(diff) < 3 || reduceMotion.matches) { me.x = me.target; me.target = null; }
        else v = Math.sign(diff) * Math.min(sp, Math.abs(diff) / dt);
      }
      const k2 = keys.size > 0;
      if (wasKey && !k2) snap(me.dir);
      wasKey = k2;
      me.x = Math.min(LAST + 300, Math.max(-560, me.x + v * dt));
      const moving = Math.abs(v) > 1;
      if (moving) me.dir = Math.sign(v);
      if (me.node) {
        me.node.classList.toggle('walking', moving);
        me.node.classList.toggle('walker--left', me.dir < 0);
        me.node.style.transform = `translate3d(${n(me.x - me.w / 2)}px,${n(LANE - me.h)}px,0)`;
        me.node.style.zIndex = String(LANE + 3000);
      }
      place(false);
      if (frame++ % 8 === 0) cull();
      // the Chalet in front of the visitor, once they stand still (it stays lit while they set off)
      if (!entered) setNear(null);
      else if (!moving) setNear(nearest());
      else if (near && Math.abs(near.x - me.x) > 40) setNear(null);
      counter(now, moving);
      moveCamera(dt, now);

      // the two sponsor carriers come in from opposite sides and cross mid-street:
      // once one has left the view and the other is out of sight too, both come back,
      // one from each side, timed to meet in the middle (sides swap every time)
      const ads = people.filter((g) => g.ad && g.v);
      if (ads.length === 2) {
        const out = (g) => g.x < camX - 700 || g.x > camX + viewW + 700;
        const seen = (g) => g.x > camX - 150 && g.x < camX + viewW + 150;
        if (ads.some(out) && !ads.some(seen)) {
          adRound++;
          const mid = camX + viewW / 2, T = (viewW / 2 + 300) / Math.min(...ads.map((g) => g.speed));
          ads.forEach((g, k) => {
            const fromLeft = (k + adRound) % 2 === 0;
            g.x = fromLeft ? mid - g.speed * T : mid + g.speed * T;
            g.v = fromLeft ? g.speed : -g.speed;
          });
        }
      }
      for (const g of people) {
        g.x += g.v * dt;
        if (g.ad) { /* placed above */ }
        // strollers who leave the view come back in from the other side, spread out
        else if (g.x < camX - 700) { g.x = camX + viewW + 300 + g.r() * 900; g.v = -Math.abs(g.v); }
        else if (g.x > camX + viewW + 700) { g.x = camX - 300 - g.r() * 900; g.v = Math.abs(g.v); }
        g.node.classList.toggle('walker--left', g.v < 0);
        g.node.style.transform = `translate3d(${n(g.x - g.w / 2)}px,${n(g.y - g.h)}px,0)`;
        g.node.style.zIndex = String(Math.round(g.y + 3000));
        // at the counter, passers-by in front of the Chalet fade so its goods show
        g.node.classList.toggle('is-faded', Boolean(leanFor && lean > 0.3 && Math.abs(g.x - leanFor.x) < CW * 0.75));
      }
      progress();
      requestAnimationFrame(tick);
    }

    /* ---------- the little map of the street ---------- */
    const bar = $('.walk-progress', root);
    const dot = $('.walk-progress-dot', root);
    const span = Math.max(1, LAST - FIRST + 400);
    const pos = (x) => ((x - FIRST + 200) / span) * 100;
    if (bar) {
      bar.insertAdjacentHTML('afterbegin', chalets.map((c) => `<button type="button" class="walk-tick${c.b ? '' : ' walk-tick--open'}" style="left:${pos(c.x).toFixed(2)}%" data-i="${c.i}" aria-label="${c.b ? esc(c.b.name) : 'Open Chalet'}" title="${c.b ? esc(c.b.name) : 'Open Chalet'}"></button>`).join(''));
      // drag along it like a scroll bar: the visitor follows, and stops at the nearest Chalet
      let scrub = null;
      const barX = (clientX) => { const r = bar.getBoundingClientRect(); return FIRST - 200 + Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * span; };
      const nearestTo = (x) => chalets.reduce((a, q) => (Math.abs(q.x - x) < Math.abs(a.x - x) ? q : a), chalets[0]);
      bar.addEventListener('pointerdown', (e) => {
        if (!entered || e.button > 0) return;
        scrub = { id: e.pointerId, x: e.clientX, moved: false };
        try { bar.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
      });
      bar.addEventListener('pointermove', (e) => {
        if (!scrub || e.pointerId !== scrub.id) return;
        if (!scrub.moved && Math.abs(e.clientX - scrub.x) < 6) return;
        scrub.moved = true;
        bar.classList.add('is-scrubbing');
        walkTo(barX(e.clientX));
      });
      const endScrub = (e) => {
        if (!scrub || e.pointerId !== scrub.id) return;
        if (scrub.moved) { const c = nearestTo(barX(e.clientX)); if (c) walkTo(c.x); bar.dataset.scrubbed = '1'; setTimeout(() => delete bar.dataset.scrubbed, 80); }
        bar.classList.remove('is-scrubbing');
        scrub = null;
      };
      bar.addEventListener('pointerup', endScrub);
      bar.addEventListener('pointercancel', endScrub);
      bar.addEventListener('click', (e) => {
        if (bar.dataset.scrubbed) return;
        if (!entered) { start(); return; }
        const t = e.target.closest('.walk-tick');
        if (t) { walkTo(chalets[Number(t.dataset.i)].x); return; }
        const r = bar.getBoundingClientRect();
        const x = FIRST - 200 + ((e.clientX - r.left) / r.width) * span;
        const c = chalets.reduce((a, q) => (Math.abs(q.x - x) < Math.abs(a.x - x) ? q : a), chalets[0]);
        if (c) walkTo(c.x);
      });
    }
    function progress() { if (dot) dot.style.left = Math.min(100, Math.max(0, pos(me.x))).toFixed(2) + '%'; }

    // every few seconds, each window moves on to its next product
    if (!reduceMotion.matches) setInterval(() => {
      if (document.hidden) return;
      world.querySelectorAll('.chalet-show').forEach((sh) => {
        const it = sh.querySelectorAll('.cs-item');
        if (it.length < 2) return;
        const i = [...it].findIndex((x) => x.classList.contains('on'));
        it.forEach((x, k) => x.classList.toggle('on', k === (i + 1) % it.length));
      });
    }, 3600);

    fit();
    if (window.ResizeObserver) new ResizeObserver(fit).observe(root);
    else window.addEventListener('resize', fit);
    requestAnimationFrame(tick);

    return {
      enter() { entered = true; root.classList.add('is-walking'); if (chalets[0]) walkTo(chalets[0].x); },
      // a shared chalet address: start in front of that Chalet, no stroll
      standAt(id) {
        const c = chalets.find((q) => q.b && q.b.id === id);
        if (!c) return false;
        entered = true;
        root.classList.add('is-walking');
        me.x = c.x; me.target = null;
        place(true);
        return true;
      },
      openNear() { if (near) chooseChalet(near); },
      // back out of the Chalet's door, to the same spot on the street
      leave: leaveChalet,
      walkTo,
      get count() { return chalets.filter((c) => c.b).length; }
    };
  };
})();
