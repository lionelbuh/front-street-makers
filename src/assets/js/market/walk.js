/*
 * WALK — stroll down Front Street between the Chalets (preview).
 *
 *   TH.mountWalk({ root, slots, onOpen, onOpenFree, onNear })
 *     root        the .walk element (a .market, so Daytime / Evening applies)
 *     slots       every Chalet along the street, in order: a business, or null
 *                 for an open Chalet
 *     onOpen(b)   step inside a business's Chalet
 *     onOpenFree  an open Chalet was chosen
 *
 * The same lightweight 3D street as the arch view (entrance.js), with the
 * same drawings: buildings, Chalets, lamps, trees and string lights from
 * street-scene.js and stall.js. The camera walks forward along the central
 * walkway. Only the stretch of street around the visitor is in the page at
 * any time, so 20 or 200 Chalets cost a phone the same.
 */
(function () {
  'use strict';
  const TH = (window.TH = window.TH || {});
  const $ = (s, el = document) => el.querySelector(s);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // stage and street geometry, as in the arch view
  const SW = 2600, SH = 1000;
  const LANE = 380, WALL = 760, SP = 700;
  const CW = 300, CH = 375;            // a Chalet's size on the street
  const EYE = 1300;                     // the CSS perspective: the visitor's eye
  const AHEAD = 6200, BEHIND = 1150;    // what is kept in the page around the visitor
  const START = -260;                   // standing just inside the arch
  const STOP = 620;                     // how far in front of a Chalet the visitor stops
  const SPEED = 1100;                   // walking speed, units per second

  TH.mountWalk = function mountWalk({ root, slots = [], onOpen = () => {}, onOpenFree = () => {}, onNear = () => {} } = {}) {
    const stage = $('.walk-stage', root);
    if (!stage || !TH.SCENE_KIT || !TH.renderChalet) return null;
    const K = TH.SCENE_KIT;
    const { n, rect, circ, ell } = K;

    const defs = `<defs><pattern id="ent-planks" width="22" height="18" patternUnits="userSpaceOnUse"><rect width="1.5" height="18" fill="rgba(40,25,15,.25)"/></pattern>
      <pattern id="clap" width="40" height="10" patternUnits="userSpaceOnUse"><rect y="8.6" width="40" height="1.4" fill="rgba(40,25,15,.16)"/><rect y="0" width="40" height="1" fill="rgba(255,255,255,.10)"/></pattern>
      <pattern id="bricks" width="26" height="13" patternUnits="userSpaceOnUse"><rect y="5.8" width="26" height="1.2" fill="rgba(235,220,195,.35)"/><rect y="12" width="26" height="1.2" fill="rgba(235,220,195,.35)"/><rect x="0" y="0" width="1.2" height="6" fill="rgba(235,220,195,.35)"/><rect x="13" y="6.5" width="1.2" height="6" fill="rgba(235,220,195,.35)"/></pattern>
      <pattern id="shingle" width="12" height="8" patternUnits="userSpaceOnUse"><path d="M0,8 q6,-6 12,0" fill="none" stroke="rgba(0,0,0,.18)" stroke-width="1"/></pattern>
      <linearGradient id="porchShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e140c" stop-opacity=".38"/><stop offset="1" stop-color="#1e140c" stop-opacity="0"/></linearGradient>
      <radialGradient id="halo"><stop offset="0" stop-color="#ffd27a" stop-opacity=".75"/><stop offset=".35" stop-color="#ffb24a" stop-opacity=".25"/><stop offset="1" stop-color="#ff9a3a" stop-opacity="0"/></radialGradient></defs>`;
    const svg = (vb, body, extra = '') => `<svg viewBox="${vb}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" ${extra}>${defs}${body}</svg>`;
    const el = (tag, cls, style, html = '') => { const d = document.createElement(tag); d.className = cls; Object.assign(d.style, style); d.innerHTML = html; return d; };

    /* ---------- the fixed backdrop: sky, mountains and hills ---------- */
    const sky = document.createElement('div');
    TH.renderMountains(sky);
    const mtn = sky.innerHTML.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
    TH.renderHills(sky);
    const hills = sky.innerHTML.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
    stage.innerHTML = '';
    stage.appendChild(el('div', 'walk-sky', {}, svg(`0 0 ${SW} ${SH}`, `<g transform="translate(-50,128)"><svg width="2700" height="820" viewBox="0 0 2700 820" preserveAspectRatio="none" overflow="visible">${mtn}${hills}</svg></g>`)));
    const world = el('div', 'walk-world', {});
    stage.appendChild(world);
    // the gateway arch, in front of everything until the visitor walks through it
    stage.appendChild(el('div', 'walk-arch', { left: (SW - 1600) / 2 + 'px', width: '1600px' }, svg('0 -60 1500 880', `<g class="ent-arch-g">${K.gatewayArch()}</g>`, 'preserveAspectRatio="xMidYMax slice"')));

    /* ---------- the street plan: every piece and where it stands ---------- */
    const items = [];      // { d0, d1, make }  d = distance down the street
    const chalets = [];    // { b, side, d, i }
    const last = Math.max(slots.length, 2);
    const rows = Math.ceil(last / 2);
    const LENGTH = 220 + rows * SP + 900;  // where the street ends

    // the Chalets, two per row, staggered left and right
    slots.forEach((b, i) => {
      const side = i % 2 ? 1 : -1, row = Math.floor(i / 2);
      const d = (side < 0 ? 220 : 570) + row * SP;
      const c = { b, side, d, i };
      chalets.push(c);
      items.push({ d0: d - 40, d1: d + 40, chalet: c, make: () => makeChalet(c) });
    });
    // lamps and pepper trees between them, as in the arch view
    for (let row = 0; row < rows; row++) {
      [-1, 1].forEach((side) => {
        const ld = (side < 0 ? 220 : 570) + row * SP + SP / 2;
        if (ld > LENGTH - 500) return;
        const tree = (row + (side > 0 ? 1 : 0)) % 3 === 2;
        items.push({ d0: ld - 10, d1: ld + 10, make: () => (tree ? makeTree(side, ld, row) : makeLamp(side, ld)) });
      });
    }
    // string lights across the street
    for (let d = 250; d < LENGTH - 300; d += 650) items.push({ d0: d - 10, d1: d + 10, make: () => makeFestoon(d) });
    // the facades along both sides, one building at a time
    const LEFT = [['victorianGrey', 360], ['westernBalcony', 340], ['hotelTemecula', 520], ['tree', 140], ['victorianGrey', 360], ['mercantile', 380], ['bank1914', 400], ['weltyStore', 360], ['machadoStore', 420]];
    const RIGHT = [['bank1914', 400], ['woodClock', 400], ['theaterRow', 440], ['tree', 140], ['weltyStore', 360], ['falseFront', 260], ['mercantile', 380], ['victorianGrey', 360], ['bank1914', 400]];
    [[LEFT, -1], [RIGHT, 1]].forEach(([list, side]) => {
      let d = -1100, k = 0;
      while (d < LENGTH) {
        const [type, w] = list[k % list.length];
        const d0 = d, seed = (side < 0 ? 4 : 11) + k;
        items.push({ d0, d1: d0 + 2 * w, make: () => makeFacade(side, d0, type, w, seed) });
        d += 2 * w; k++;
      }
    });
    // the walkway and boardwalks, in tiles
    const TILE = 704;  // 16 paving rows of 44; short tiles keep each 3D layer small
    for (let d = -1100; d < LENGTH + 600; d += TILE) items.push({ d0: d, d1: d + TILE, make: () => makeGround(d) });
    // the end of the street
    items.push({ d0: LENGTH, d1: LENGTH + 10, make: makeEnd });
    items.sort((a, b) => a.d0 - b.d0);

    /* ---------- pieces ---------- */
    function place(node, d) { node.style.transform = `translateZ(${-d}px)` + (node.dataset.rot || ''); }
    function makeChalet(c) {
      const k = CW / TH.CHALET.width, BW = TH.CHALET.box * k, BL = TH.CHALET.left * k;
      const node = el('button', 'walk-chalet' + (c.b ? '' : ' walk-chalet--open'), {
        left: c.side * 540 - CW / 2 - BL + 'px', top: -CH + 'px', width: BW + 'px', height: CH + 'px',
        transformOrigin: `${((BL + CW / 2) / BW) * 100}% 100%`
      }, c.b ? TH.renderChalet(c.b) : TH.renderEmptyChalet());
      node.type = 'button';
      node.tabIndex = -1;
      node.dataset.rot = ` rotateY(${-c.side * 62}deg)`;
      node.setAttribute('aria-hidden', 'true');
      const show = c.b && Array.isArray(c.b.showcase) ? c.b.showcase.filter((p) => p.thumb || p.url).slice(0, 4) : [];
      if (show.length) node.insertAdjacentHTML('beforeend', `<span class="chalet-show" aria-hidden="true">${show.map((p, j) => `<span class="cs-item${j ? '' : ' on'}"><img src="${esc(p.thumb || p.url)}" alt="" loading="lazy" decoding="async"><span class="cs-tag"><span class="cs-name">${esc(p.name)}</span>${p.price ? `<span class="cs-price">${esc(p.price)}</span>` : ''}</span></span>`).join('')}</span>`);
      node.addEventListener('click', (e) => { e.stopPropagation(); chooseChalet(c); });
      c.node = node;
      if (c === near) node.classList.add('is-near');
      place(node, c.d);
      return node;
    }
    function makeLamp(side, d) {
      K.resetLights();
      const lamp = K.twinLamp(60, 430, 60);
      const st = { left: side * 400 - 78 + 'px', top: '-559px', width: '156px', height: '559px' };
      const wrap = el('div', 'walk-group', {});
      const a = el('div', 'walk-plane', st, svg('0 0 120 430', lamp));
      const g = el('div', 'walk-glow', st, svg('0 0 120 430', K.lights()));
      g.style.transform = 'translateZ(2px)';
      wrap.append(a, g);
      place(wrap, d);
      return wrap;
    }
    function makeTree(side, d, row) {
      const node = el('div', 'walk-plane walk-tree', { left: side * 430 - 323 + 'px', top: '-619px', width: '646px', height: '619px' },
        svg('-40 110 380 364', `<g class="ent-sway">${K.tree(0, 300, 40 + row * 7 + side, { top: 150 })}</g>`));
      place(node, d);
      return node;
    }
    function makeFestoon(d) {
      let cord = '', glow = '';
      const sag = 90 + (d % 3) * 20;
      cord += `<path d="M0,20 Q760,${20 + 2 * sag} 1520,20" stroke="#2d2a26" stroke-width="3" fill="none"/>`;
      for (let i = 1; i < 20; i++) {
        const t = i / 20, bx = 2 * t * (1 - t) * 760 + t * t * 1520, by = (1 - t) * (1 - t) * 20 + 2 * t * (1 - t) * (20 + 2 * sag) + t * t * 20;
        cord += `<path d="M${n(bx)},${n(by)} v10" stroke="#2d2a26" stroke-width="2"/>` + ell(bx, by + 18, 6.5, 9, 'class="bulb"');
        glow += circ(bx, by + 18, 30, 'fill="url(#halo)"') + ell(bx, by + 18, 6, 8.5, 'fill="#fff1c9"');
      }
      const st = { left: -WALL + 'px', top: '-840px', width: 2 * WALL + 'px', height: '300px' };
      const wrap = el('div', 'walk-group', {});
      const g = el('div', 'walk-glow', st, svg('0 0 1520 300', glow));
      g.style.transform = 'translateZ(2px)';
      wrap.append(el('div', 'walk-plane', st, svg('0 0 1520 300', cord)), g);
      place(wrap, d);
      return wrap;
    }
    function makeFacade(side, d0, type, w, seed) {
      K.resetLights();
      const body = (type === 'tree' ? K.tree(-30, w + 60, seed * 17) : K[type](0, w, { color: '#d8cdb6', parapet: 'peak' })) +
        rect(0, K.BASE, w, 20, 'fill="#9c7c5a"') + rect(0, K.BASE, w, 20, 'fill="url(#ent-planks)"');
      const lights = K.lights();
      const W2 = 2 * w, h = 980;
      // left side: the building's left end is nearest; right side: its right end is nearest
      const base = side < 0
        ? { left: -WALL + 'px', top: -h + 'px', width: W2 + 'px', height: h + 'px', transformOrigin: '0 100%' }
        : { left: WALL - W2 + 'px', top: -h + 'px', width: W2 + 'px', height: h + 'px', transformOrigin: '100% 100%' };
      const rot = side < 0 ? 'rotateY(90deg)' : 'rotateY(-90deg)';
      const wrap = el('div', 'walk-group', {});
      const a = el('div', 'walk-plane', base, svg(`0 0 ${w} 490`, body));
      a.style.transform = rot;
      wrap.appendChild(a);
      if (lights) {
        const g = el('div', 'walk-glow', base, svg(`0 0 ${w} 490`, lights));
        g.style.transform = `translateX(${-side * 3}px) ${rot}`;
        wrap.appendChild(g);
      }
      // the facade begins at d0 and runs 2w down the street
      place(wrap, side < 0 ? d0 : d0 + W2);
      return wrap;
    }
    function makeGround(d) {
      const wrap = el('div', 'walk-group', {});
      const flat = { top: '0', height: TILE + 'px', transformOrigin: '50% 0', transform: 'rotateX(-90deg)' };
      wrap.appendChild(el('div', 'walk-plane walk-floor', Object.assign({ left: -LANE + 'px', width: 2 * LANE + 'px' }, flat)));
      [-1, 1].forEach((side) => wrap.appendChild(el('div', 'walk-plane walk-boards', Object.assign({ left: (side < 0 ? -WALL : LANE) + 'px', width: WALL - LANE + 'px' }, flat))));
      place(wrap, d);
      return wrap;
    }
    function makeEnd() {
      K.resetLights();
      let ex = 0, eb = '';
      [['hotelTemecula', 520], ['tree', 120], ['woodClock', 400]].forEach(([type, w]) => { eb += type === 'tree' ? K.tree(ex - 30, w + 60, 77) : K[type](ex, w); ex += w; });
      eb += rect(0, K.BASE, ex, 20, 'fill="#9c7c5a"');
      const eh = 490 * ((2 * WALL) / ex);
      const st = { left: -WALL + 'px', top: -eh + 'px', width: 2 * WALL + 'px', height: eh + 'px' };
      const wrap = el('div', 'walk-group', {});
      const g = el('div', 'walk-glow', st, svg(`0 0 ${ex} 490`, K.lights()));
      g.style.transform = 'translateZ(3px)';
      wrap.append(el('div', 'walk-plane', st, svg(`0 0 ${ex} 490`, eb)), g);
      // the signpost, in front of the last buildings
      const sign = `${rect(146, 0, 8, 266, 'fill="#5e4430"')}${rect(0, 20, 300, 80, 'rx="4" fill="#c9a77c"')}${rect(6, 26, 288, 68, 'rx="3" fill="#efe3c8"')}` +
        `<text x="150" y="56" text-anchor="middle" class="sign-paint" font-size="19" fill="#3b2f25">End of Front Street</text>` +
        `<text x="150" y="80" text-anchor="middle" class="sign-small" font-size="10" fill="#6b4a32" letter-spacing="1.6">EVERY BUSINESS IS IN THE MARKETPLACE</text>`;
      const s = el('div', 'walk-plane', { left: '-300px', top: '-532px', width: '600px', height: '532px' }, svg('0 0 300 266', sign));
      s.style.transform = 'translateZ(700px)';
      wrap.appendChild(s);
      place(wrap, LENGTH);
      return wrap;
    }

    /* ---------- strollers on the walkway ---------- */
    const people = [];
    if (TH.crowdKit && !reduceMotion.matches) {
      const C = TH.crowdKit, r = C.rng(271);
      ['couple', 'single', 'family', 'single', 'grand', 'dog', 'couple', 'single'].forEach((type) => {
        const shape = C.makeGroup(type, r), P = 1.6;
        const w = (shape.maxX - shape.minX) * P, h = (shape.bottom - shape.top) * P;
        const node = el('div', 'walk-person walker walking', { left: -w / 2 + 'px', top: -h + 'px', width: w + 'px', height: h + 'px' },
          `<svg viewBox="${shape.minX} ${shape.top} ${shape.maxX - shape.minX} ${shape.bottom - shape.top}" preserveAspectRatio="none" aria-hidden="true" focusable="false"><g class="figure">${shape.svg}</g></svg>`);
        world.appendChild(node);
        const g = { node, d: 900 + r() * 4600, x: -280 + r() * 560, vd: (r() < 0.5 ? 1 : -1) * (90 + r() * 60), vx: (r() < 0.5 ? -1 : 1) * (10 + r() * 14) };
        node.classList.toggle('walker--left', g.vx < 0);
        people.push(g);
      });
    }

    /* ---------- keeping only what is near ---------- */
    const mounted = new Map();
    function cull() {
      const lo = cam - BEHIND, hi = cam + AHEAD;
      for (const it of items) {
        const want = it.d1 > lo && it.d0 < hi;
        const has = mounted.get(it);
        if (want && !has) { const node = it.make(); world.appendChild(node); mounted.set(it, node); }
        else if (!want && has) { has.remove(); mounted.delete(it); if (it.chalet) it.chalet.node = null; }
      }
    }

    /* ---------- the camera ---------- */
    let cam = START, vel = 0, target = null, yaw = 0, look = 0, entered = false;
    const MAXCAM = LENGTH - 1500;
    const stopFor = (c) => Math.max(START, c.d - STOP);
    function nearest() {
      let best = null, bd = 1e9;
      for (const c of chalets) {
        const ahead = c.d - cam;
        if (ahead < 300 || ahead > 1150) continue;
        const dist = Math.abs(ahead - STOP);
        if (dist < bd) { bd = dist; best = c; }
      }
      return best;
    }
    let near = null;
    function setNear(c) {
      if (c === near) return;
      if (near && near.node) near.node.classList.remove('is-near');
      near = c;
      if (near && near.node) near.node.classList.add('is-near');
      onNear(near ? { b: near.b, side: near.side, index: near.i } : null);
    }
    function chooseChalet(c) {
      if (!entered) return;
      if (c === near && Math.abs(c.d - cam - STOP) < 260) return c.b ? onOpen(c.b) : onOpenFree();
      walkTo(stopFor(c));
    }
    function walkTo(z) { target = Math.min(MAXCAM, Math.max(START, z)); }

    /* ---------- fit the stage to the frame ---------- */
    function fit() {
      const W = root.clientWidth, H = root.clientHeight;
      if (!W || !H) return;
      // a phone held upright sees a wider slice of the street than a plain "cover" would give
      const k = Math.min(Math.max(W / SW, H / SH), W / 1500);
      stage.style.transform = `translate(${n(W / 2 - 1300 * k)}px,${n(H * 0.46 - 500 * k)}px) scale(${k})`;
    }
    fit();
    if (window.ResizeObserver) new ResizeObserver(fit).observe(root);
    else window.addEventListener('resize', fit);

    /* ---------- moving: keys, wheel, drag and swipe, buttons ---------- */
    const keys = new Set();
    let hold = 0; // -1 / 0 / 1 from the on-screen buttons
    root.addEventListener('keydown', (e) => {
      if (!entered) return;
      const k = e.key.toLowerCase();
      if (['arrowup', 'w', 'arrowdown', 's'].includes(k)) { keys.add(k); target = null; e.preventDefault(); }
      else if (k === 'arrowright' || k === 'd') { e.preventDefault(); stepChalet(1); }
      else if (k === 'arrowleft' || k === 'a') { e.preventDefault(); stepChalet(-1); }
      else if (k === 'enter' && near && e.target === root) { e.preventDefault(); chooseChalet(near); }
    });
    root.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => keys.clear());
    function stepChalet(dir) {
      const here = target == null ? cam : target;
      const list = chalets.map(stopFor);
      const next = dir > 0 ? list.find((z) => z > here + 40) : list.slice().reverse().find((z) => z < here - 40);
      if (next != null) walkTo(next);
    }
    root.addEventListener('wheel', (e) => {
      if (!entered) return;
      e.preventDefault();
      const dy = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY;
      walkTo((target == null ? cam : target) + dy * 2.2);
    }, { passive: false });
    let drag = null;
    root.addEventListener('pointerdown', (e) => {
      if (!entered || e.button > 0 || e.target.closest('.walk-ui')) return;
      drag = { y: e.clientY, x: e.clientX, cam, t: performance.now(), moved: false, id: e.pointerId };
    });
    root.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' && !drag) { look = ((e.clientX / root.clientWidth) - 0.5) * 6; }
      if (!drag || e.pointerId !== drag.id) return;
      const dy = e.clientY - drag.y;
      if (!drag.moved && Math.abs(dy) < 8) return;
      if (!drag.moved) { drag.moved = true; try { root.setPointerCapture(e.pointerId); } catch (err) { /* fine */ } }
      // swipe up (or drag up) walks forward
      const per = 3200 / Math.max(root.clientHeight, 300);
      target = null; vel = 0;
      cam = Math.min(MAXCAM, Math.max(START, drag.cam - dy * per));
      const now = performance.now();
      drag.v = (drag.lastCam != null ? (cam - drag.lastCam) / Math.max(1, now - drag.lastT) * 1000 : 0);
      drag.lastCam = cam; drag.lastT = now;
    });
    const endDrag = (e) => {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      if (drag.moved) { vel = Math.max(-2600, Math.min(2600, drag.v || 0)); root.dataset.justDragged = '1'; setTimeout(() => delete root.dataset.justDragged, 60); }
      drag = null;
    };
    root.addEventListener('pointerup', endDrag);
    root.addEventListener('pointercancel', endDrag);
    root.addEventListener('click', (e) => { if (root.dataset.justDragged) e.stopPropagation(); }, true);
    const holdBtn = (btn, dir) => {
      if (!btn) return;
      const on = (e) => { e.preventDefault(); hold = dir; target = null; };
      const off = () => { hold = 0; };
      btn.addEventListener('pointerdown', on);
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => btn.addEventListener(t, off));
      btn.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); stepChalet(dir); } });
      btn.addEventListener('click', (e) => { if (e.detail === 0) stepChalet(dir); });
    };
    holdBtn($('.walk-fwd', root), 1);
    holdBtn($('.walk-back', root), -1);

    /* ---------- the walking loop ---------- */
    let lastT = performance.now(), frame = 0;
    function tick(now) {
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      const fwd = keys.has('arrowup') || keys.has('w') ? 1 : keys.has('arrowdown') || keys.has('s') ? -1 : hold;
      if (!entered) { /* standing at the arch */ }
      else if (fwd) { vel += (fwd * SPEED - vel) * Math.min(1, dt * 5); }
      else if (target != null) {
        const diff = target - cam;
        vel = reduceMotion.matches ? diff / Math.max(dt, 0.016) : Math.max(-SPEED * 1.6, Math.min(SPEED * 1.6, diff * 3.2));
        if (Math.abs(diff) < 2) { cam = target; target = null; vel = 0; }
      } else if (!drag) {
        vel *= Math.pow(0.04, dt);
        if (Math.abs(vel) < 25) {
          vel = 0;
          // drift gently to a stop in front of a nearby Chalet
          const c = nearest();
          if (c && Math.abs(stopFor(c) - cam) < 220 && Math.abs(stopFor(c) - cam) > 2) target = stopFor(c);
        }
      }
      if (!drag) cam = Math.min(MAXCAM, Math.max(START, cam + vel * dt));
      if (cam <= START || cam >= MAXCAM) vel = 0;

      // look a little toward the Chalet in front of you (more on an upright phone)
      const c = entered ? nearest() : null;
      const moving = Math.abs(vel) > 120;
      const portrait = root.clientHeight > root.clientWidth;
      const want = c && !moving ? c.side * (portrait ? 13 : 5) : 0;
      yaw += ((want + look) - yaw) * Math.min(1, dt * (reduceMotion.matches ? 60 : 2.4));
      world.style.transform = `translateZ(${EYE}px) rotateY(${n(yaw)}deg) translateZ(${n(cam - EYE)}px)`;
      if (frame++ % 6 === 0) cull();
      setNear(c);

      for (const g of people) {
        g.d += g.vd * dt; g.x += g.vx * dt;
        if (Math.abs(g.x) > LANE - 70) { g.vx = -g.vx; g.x = Math.sign(g.x) * (LANE - 70); g.node.classList.toggle('walker--left', g.vx < 0); }
        if (g.d < cam + 500) g.d = cam + 4800;
        if (g.d > cam + 5400) g.d = cam + 700;
        g.node.style.transform = `translate3d(${n(g.x)}px,0,${n(-g.d)}px)`;
      }
      progress();
      requestAnimationFrame(tick);
    }

    /* ---------- the little map of the street ---------- */
    const bar = $('.walk-progress', root);
    const dot = $('.walk-progress-dot', root);
    if (bar) {
      bar.insertAdjacentHTML('afterbegin', chalets.map((c) => `<button type="button" class="walk-tick${c.b ? '' : ' walk-tick--open'}" style="left:${(stopFor(c) - START) / (MAXCAM - START) * 100}%" data-i="${c.i}" aria-label="${c.b ? esc(c.b.name) : 'Open Chalet'}" title="${c.b ? esc(c.b.name) : 'Open Chalet'}"></button>`).join(''));
      bar.addEventListener('click', (e) => {
        const t = e.target.closest('.walk-tick');
        if (t) { walkTo(stopFor(chalets[Number(t.dataset.i)])); return; }
        const r = bar.getBoundingClientRect();
        walkTo(START + ((e.clientX - r.left) / r.width) * (MAXCAM - START));
      });
    }
    function progress() { if (dot) dot.style.left = ((cam - START) / (MAXCAM - START) * 100).toFixed(2) + '%'; }

    // every few seconds, each window moves on to its next product
    if (!reduceMotion.matches) setInterval(() => {
      if (document.hidden) return;
      world.querySelectorAll('.chalet-show').forEach((s) => {
        const it = s.querySelectorAll('.cs-item');
        if (it.length < 2) return;
        const i = [...it].findIndex((x) => x.classList.contains('on'));
        it.forEach((x, k) => x.classList.toggle('on', k === (i + 1) % it.length));
      });
    }, 3600);

    cull();
    requestAnimationFrame(tick);

    return {
      enter() { entered = true; root.classList.add('is-walking'); walkTo(stopFor(chalets[0] || { d: 900 })); root.focus({ preventScroll: true }); },
      openNear() { if (near) chooseChalet(near); },
      walkTo,
      get count() { return chalets.filter((c) => c.b).length; }
    };
  };
})();
