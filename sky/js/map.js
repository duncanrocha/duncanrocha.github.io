/* The sky map: the whole sky as a disc, straight up in the middle. Draws on a canvas, knows nothing about lists or settings. */
const SkyMap = (Night => {
  const rad = Math.PI / 180, TAU = Math.PI * 2;
  let cv, cx, W = 0, H = 0, R = 0, dpr = 1, stars = [], lines = [], cons = [], milky = [], names = {}, night = null, rotFor = null;
  let turned = 180, zoom = 1, ox = 0, oy = 0, hits = [], last = null, mat = null;

  function load(s, l, m) {
    stars = s.s.map(([ra, de, mag, ci], i) => ({ j: Night.vec(ra, de), mag, ci, n: s.n[i] })); lines = l.l.map(p => p.map(q => ({ j: Night.vec(...q) })));
    cons = Object.values(l.c).map(([n, ra, de, rank]) => ({ n, rank, j: Night.vec(ra, de) })); milky = m.map(([ra, de, l]) => ({ l, j: Night.vec(ra, de) }));
  }
  function forNight(n) {
    if (n === night) return; night = n;
    for (const list of [stars, cons, milky, ...lines]) for (const p of list) p.v = Night.turn(n.rot, p.j);
  }
  /* unit vector to a point on the disc */
  function spot(v) {
    const e = Night.dot(mat[0], v), n = Night.dot(mat[1], v), u = Night.dot(mat[2], v), k = 1 / (1 + Math.max(u, -.95));
    return place(e * k, n * k, u);
  }
  function place(x, y, u) {                                       // x east, y north, in disc radii
    const a = (turned - 180) * rad, c = Math.cos(a), s = Math.sin(a), X = -(x * c - y * s), Y = -(x * s + y * c);
    return { x: W / 2 + ox + X * R * zoom, y: H / 2 + oy + Y * R * zoom, u };
  }
  const azalt = (az, alt) => { const k = Math.tan((90 - alt) / 2 * rad); return place(Math.sin(az * rad) * k, Math.cos(az * rad) * k, Math.sin(alt * rad)); };

  function resize() {
    const b = cv.getBoundingClientRect(); dpr = Math.min(3, devicePixelRatio || 1); W = b.width; H = b.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); R = Math.min(W, H) / 2 - 19;
  }
  function init(canvas) { cv = canvas; cx = cv.getContext('2d'); resize(); }

  const mix = (a, b, f) => a.map((v, i) => Math.round(v + (b[i] - v) * f));
  function backdrop(sun, red) {
    if (red) return ['#0d0000', '#1c0000'];
    const stops = [[-18, [21, 20, 46], [29, 27, 62]], [-12, [27, 30, 72], [48, 48, 104]], [-6, [48, 66, 128], [150, 104, 142]], [0, [88, 126, 190], [244, 176, 140]], [6, [104, 160, 220], [190, 216, 236]]];
    let i = 0; while (i < stops.length - 2 && sun > stops[i + 1][0]) i++;
    const f = Math.min(1, Math.max(0, (sun - stops[i][0]) / (stops[i + 1][0] - stops[i][0])));
    return [1, 2].map(k => `rgb(${mix(stops[i][k], stops[i + 1][k], f)})`);
  }

  const puffs = {}, soft = document.createElement('canvas');
  function glow(col) {
    if (puffs[col]) return puffs[col]; const k = document.createElement('canvas'); k.width = k.height = 64; const g = k.getContext('2d'), f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    f.addColorStop(0, col); f.addColorStop(.45, col + 'b0'); f.addColorStop(1, col + '00'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); return puffs[col] = k;
  }

  /* s: {time, sun, objects: [{id, v, k, label, score, big}], picked, pal, path: [vectors by hour], site} */
  function draw(s) {
    if (!night || !W) return; last = s; mat = Night.enu(s.time, s.site);
    const c = cx, P = s.pal, red = P.red, big = R * zoom; hits = [];
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    const mid = { x: W / 2 + ox, y: H / 2 + oy };
    c.save(); c.beginPath(); c.arc(mid.x, mid.y, big, 0, TAU); c.clip();
    const [top, low] = backdrop(s.sun, red), g = c.createRadialGradient(mid.x, mid.y, big * .25, mid.x, mid.y, big);
    g.addColorStop(0, top); g.addColorStop(1, low); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const dim = Math.min(1, Math.max(0, (-s.sun - 4) / 10)), on = p => p.u > -.02 && p.x > -30 && p.y > -30 && p.x < W + 30 && p.y < H + 30;

    if (dim > .2) {                                                // Milky Way
      const q4 = 5, puff = glow(P.milky); soft.width = Math.ceil(W / q4); soft.height = Math.ceil(H / q4); const m2 = soft.getContext('2d');      // drawn small and stretched: it is a blur anyway, and turning stays smooth
      for (const m of milky) { const p = spot(m.v); if (!on(p)) continue; const q = 2.6 * rad / 2 * big * 1.5 * (2 / (1 + p.u)) / q4; m2.globalAlpha = (.05 + .032 * m.l) * dim; m2.drawImage(puff, p.x / q4 - q, p.y / q4 - q, q * 2, q * 2); }
      c.imageSmoothingEnabled = true; c.drawImage(soft, 0, 0, soft.width * q4, soft.height * q4);
      c.globalAlpha = 1;
    }
    c.strokeStyle = P.grid; c.lineWidth = 1; c.globalAlpha = .5;    // heights of 30 and 60 degrees
    for (const a of [30, 60]) { c.beginPath(); c.arc(mid.x, mid.y, big * Math.tan((90 - a) / 2 * rad), 0, TAU); c.stroke(); }
    c.globalAlpha = .55 * dim + .1; c.strokeStyle = P.line; c.lineWidth = 1; c.beginPath();
    for (const l of lines) { let was = null; for (const q of l) { const p = spot(q.v); if (was && (p.u > 0 || was.u > 0) && p.u > -.3 && was.u > -.3) { c.moveTo(was.x, was.y); c.lineTo(p.x, p.y); } was = p; } }
    c.stroke(); c.globalAlpha = 1;

    const faint = 4.6 + 1.7 * Math.log2(zoom) - (1 - dim) * 5;
    const heaps = {};                                               // stars of one color and strength go in one stroke
    for (const q of stars) {
      if (q.mag > faint) break; const p = spot(q.v); if (!on(p)) continue;
      const r = Math.min(4.6, Math.max(.5, (3.4 - .62 * q.mag) * (.8 + .15 * zoom ** .5) * Math.min(1.1, R / 170)));
      const col = red ? P.star : q.ci < .1 ? '#cfe0ff' : q.ci > 1.2 ? '#ffd3a8' : '#fff7ec', h = heaps[col + (q.mag > 3.6)] ??= { col, a: q.mag > 3.6 ? .65 : 1, path: new Path2D() };
      h.path.moveTo(p.x + r, p.y); h.path.arc(p.x, p.y, r, 0, TAU);
    }
    for (const h of Object.values(heaps)) { c.fillStyle = h.col; c.globalAlpha = h.a; c.fill(h.path); }
    c.globalAlpha = 1;
    if (s.site.trees && s.site.trees.some(h => h > 0)) {            // trees and roofs
      c.fillStyle = P.trees; c.beginPath(); c.arc(mid.x, mid.y, big + 2, 0, TAU);
      for (let a = 0; a <= 360; a += 3) { const p = azalt(a, Night.horizon(s.site, a % 360)); a ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y); }
      c.fill('evenodd');
    }
    if (s.path) {                                                   // the picked object's track through the night
      c.strokeStyle = P.pick; c.lineWidth = 1.6; c.setLineDash([2, 5]); c.lineCap = 'round'; c.beginPath(); let was = null;
      for (const q of s.path) { const p = azalt(q.az, Math.max(q.alt, -3)); if (q.alt > -2) was ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y); was = q.alt > -2 ? p : null; }
      c.stroke(); c.setLineDash([]);
    }
    const st = s.sat;                                                // the space station's way across, solid where the Sun lights it
    if (st) {
      const pts = st.track.map(q => ({ ...azalt(q.az, q.alt), lit: q.lit })), side = lit => { c.beginPath(); for (let i = 1; i < pts.length; i++) if (pts[i].lit === lit) { c.moveTo(pts[i - 1].x, pts[i - 1].y); c.lineTo(pts[i].x, pts[i].y); } c.stroke(); };
      c.strokeStyle = P.ink; c.lineCap = 'butt'; c.lineWidth = 1.2; c.globalAlpha = .55; c.setLineDash([3, 4]); side(false); c.setLineDash([]); c.globalAlpha = 1; c.lineWidth = 2.4; side(true);
      const m = pts[pts.length >> 1], z = pts[(pts.length >> 1) + 1] || m, a = Math.atan2(z.y - m.y, z.x - m.x); c.fillStyle = P.ink; c.beginPath(); c.moveTo(m.x + 7 * Math.cos(a), m.y + 7 * Math.sin(a)); c.lineTo(m.x + 6 * Math.cos(a + 2.4), m.y + 6 * Math.sin(a + 2.4)); c.lineTo(m.x + 6 * Math.cos(a - 2.4), m.y + 6 * Math.sin(a - 2.4)); c.fill();
    }
    /* names keep clear of each other */
    const taken = []; const label = (t, x, y, font, col, a = 1, gap = 0, force) => {
      c.font = font; const w = c.measureText(t).width, tries = gap ? [[gap, 4], [-gap - w, 4], [-w / 2, -gap - 1], [-w / 2, gap + 11]] : [[-w / 2, 4]];
      for (const [dx, dy] of tries) {
        const b = [x + dx - 2, y + dy - 11, x + dx + w + 2, y + dy + 3];
        if (b[0] < 2 || b[2] > W - 2 || b[1] < 2 || b[3] > H - 2) continue; if ([[0, 1], [0, 3], [2, 1], [2, 3]].some(([i, j]) => Math.hypot(b[i] - W / 2 - ox, b[j] - H / 2 - oy) > R * zoom - 1)) continue;
        if (!force && taken.some(t => t[0] < b[2] && t[2] > b[0] && t[1] < b[3] && t[3] > b[1])) continue;
        taken.push(b); c.globalAlpha = a; c.lineWidth = 3; c.strokeStyle = P.halo; c.lineJoin = 'round'; c.strokeText(t, x + dx, y + dy); c.fillStyle = col; c.fillText(t, x + dx, y + dy); c.globalAlpha = 1; return true;
      }
    };
    const seen = [];
    for (const o of s.objects) { const p = spot(o.v); if (p.u > 0 && on(p) && (o.id === s.picked || o.k === 'p' || !seen.some(([q, z]) => q.k === o.k && Math.hypot(z.x - p.x, z.y - p.y) < 9))) { seen.push([o, p]); taken.push([p.x - 4, p.y - 4, p.x + 4, p.y + 4]); } }
    for (let i = seen.length; i--;) mark(c, seen[i][0], seen[i][1], P, zoom, s.picked === seen[i][0].id);
    for (const [o, p] of seen) hits.push({ id: o.id, x: p.x, y: p.y });
    if (st) {
      const p = st.now ? azalt(st.now.az, st.now.alt) : azalt(st.track[st.track.length >> 1].az, st.track[st.track.length >> 1].alt); hits.push({ id: 'ISS', x: p.x, y: p.y }); if (st.now) station(c, p, P, st.now.lit, s.picked === 'ISS');
      label(st.now ? 'Space station' : 'Space station ' + st.at, p.x, p.y, `600 13px ${P.font}`, P.ink, 1, 13, true);
    }
    let count = 0; const room = (R < 200 ? 11 : 18) * zoom ** 1.3;
    for (const [o, p] of seen.sort((a, b) => (b[0].id === s.picked) - (a[0].id === s.picked))) if (o.k === 'p' || o.id === s.picked || count < room) { if (label(o.label, p.x, p.y, `600 ${o.k === 'p' ? 13 : 12}px ${P.font}`, o.id === 'Moon' ? P.moon : P[o.k], 1, o.k === 'p' ? 10 : 8, o.id === s.picked) && o.k !== 'p') count++; }
    if (dim > .3) for (const q of stars) { if (!q.n || q.mag > .7 + 1.1 * zoom ** .8 || s.picked === 'star:' + q.n) continue; const p = spot(q.v); if (on(p) && p.u > .05) label(q.n, p.x, p.y, `400 11.5px ${P.font}`, P.soft, .9, 6); }
    for (const q of cons) { if (q.rank > (zoom > 1.6 ? 3 : 1)) continue; const p = spot(q.v); if (on(p) && p.u > .12) label(q.n, p.x, p.y, `italic 400 11.5px ${P.font}`, P.line2, .85); }
    c.restore();
    c.strokeStyle = P.rim; c.lineWidth = 1.5; c.beginPath(); c.arc(mid.x, mid.y, big, 0, TAU); c.stroke();
    c.font = `700 13px ${P.font}`; c.textAlign = 'center'; c.fillStyle = P.ink;
    ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].forEach((n, i) => {
      const p = azalt(i * 45, 0), dx = p.x - mid.x, dy = p.y - mid.y, l = Math.hypot(dx, dy), x = mid.x + dx / l * (big + 11), y = mid.y + dy / l * (big + 11);
      if (zoom === 1 && i % 2) return; c.fillText(n, Math.min(W - 10, Math.max(10, x)), Math.min(H - 4, Math.max(13, y + 5)));
    });
    c.textAlign = 'left';
  }

  /* each kind has its own shape, so the map still reads in red */
  function mark(c, o, p, P, zoom, picked) {
    const col = P[o.k], r = o.k === 'p' ? (o.id === 'Moon' ? 8 : 5.5) : 3 + (o.score || 0) * .26 + Math.log2(zoom); c.save(); c.translate(p.x, p.y);
    if (picked) { c.strokeStyle = P.pick; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, r + 6, 0, TAU); c.stroke(); }
    if (o.k === 's') return c.restore();                           // a star: it is already drawn, so only the ring
    c.fillStyle = c.strokeStyle = col; c.lineWidth = 1.7;
    if (o.k === 'p') {
      if (o.id === 'Moon') { c.rotate((turned - 180) * rad); moon(c, r, o.phase, P); } else { c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); if (o.id === 'Saturn') { c.rotate(-.4); c.beginPath(); c.ellipse(0, 0, r * 1.9, r * .6, 0, 0, TAU); c.stroke(); } }
    } else if (o.k === 'm') { c.beginPath(); c.arc(-r * .5, r * .5, r * .55, 0, TAU); c.fill(); c.globalAlpha = .7; c.beginPath(); c.moveTo(-r * .3, r * .1); c.lineTo(r * 1.4, -r * 1.4); c.moveTo(0, r * .5); c.lineTo(r * 1.5, -r * .5); c.stroke(); }
    else if (o.k === 'g') { c.rotate(-.6); c.globalAlpha = .35; c.beginPath(); c.ellipse(0, 0, r * 1.25, r * .55, 0, 0, TAU); c.fill(); c.globalAlpha = 1; c.stroke(); }
    else if (o.k === 'n') { const q = r * .8; c.globalAlpha = .4; c.beginPath(); c.roundRect(-q, -q, q * 2, q * 2, q * .35); c.fill(); c.globalAlpha = 1; c.stroke(); }
    else { c.setLineDash([2, 2.2]); c.beginPath(); c.arc(0, 0, r * .95, 0, TAU); c.stroke(); }
    c.restore();
  }
  function station(c, p, P, lit, picked) {
    c.save(); c.translate(p.x, p.y); c.fillStyle = P.panel; c.beginPath(); c.arc(0, 0, 11, 0, TAU); c.fill(); c.strokeStyle = picked ? P.pick : P.rim; c.lineWidth = picked ? 2 : 1; c.stroke(); c.rotate(-.5); c.globalAlpha = lit ? 1 : .5; c.fillStyle = P.ink; c.fillRect(-7.5, -.8, 15, 1.6); c.fillRect(-1.8, -2.6, 3.6, 5.2); for (const x of [-7.5, 4.2]) c.fillRect(x, -4.5, 3.3, 9); c.restore();
  }
  function moon(c, r, phase, P) {                                  // phase 0 new, 180 full; lit side to the west while it grows
    c.fillStyle = P.moonDark; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
    const grow = phase < 180, k = Math.cos(phase * rad); c.fillStyle = P.moon; c.beginPath(); c.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, !grow); c.ellipse(0, 0, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, grow ? k > 0 : k < 0); c.fill();
    c.strokeStyle = P.moon; c.lineWidth = .8; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
  }

  const near = (x, y) => { let b = null, d = 26; for (const h of hits) { const q = Math.hypot(h.x - x, h.y - y); if (q < d) { d = q; b = h; } } return b && b.id; };
  function hold() { const m = R * (zoom - 1) + 10; ox = Math.min(m, Math.max(-m, ox)); oy = Math.min(m, Math.max(-m, oy)); if (zoom === 1) ox = oy = 0; }
  function scale(f, x = W / 2, y = H / 2) { trip = null; const z = Math.min(9, Math.max(1, zoom * f)), k = z / zoom; ox = (x - W / 2) * (1 - k) + ox * k; oy = (y - H / 2) * (1 - k) + oy * k; zoom = z; hold(); again(); }
  function pan(dx, dy) { trip = null; ox += dx; oy += dy; hold(); again(); }
  function face(az) { trip = null; turned = (az % 360 + 360) % 360; again(); }
  function twist(deg, x, y) {                                    // clockwise, around a point such as the middle of two fingers
    const a = deg * rad, c = Math.cos(a), s = Math.sin(a), dx = W / 2 + ox - x, dy = H / 2 + oy - y; ox = x + dx * c - dy * s - W / 2; oy = y + dx * s + dy * c - H / 2; hold(); face(turned + deg);
  }
  function reset() { trip = null; zoom = 1; ox = oy = 0; again(); }
  /* Glide to an object: zoomed in, in the middle, with its own direction at the bottom, as it stands when you face it. No object: back to the whole sky. */
  let trip = null;
  function glide(v, az, z, ms) {
    if (!ms) { if (trip) Object.assign(trip, { v, az }); else { turned = az; zoom = z; ox = oy = 0; centre(v, 1, null); } return; }
    const p = v && spot(v), me = trip = { v, az, t0: performance.now(), a: turned, z0: zoom, z, from: v ? [p.x, p.y] : [ox, oy] };
    const step = now => {
      if (trip !== me) return; const f = Math.min(1, Math.max(0, (now - me.t0) / ms)), e = f < .5 ? 2 * f * f : 1 - 2 * (1 - f) ** 2; let d = (me.az - me.a) % 360; if (d > 180) d -= 360; if (d < -180) d += 360;
      turned = ((me.a + d * e) % 360 + 360) % 360; zoom = me.z0 * (me.z / me.z0) ** e; if (f === 1) { zoom = me.z; trip = null; }
      if (me.v) centre(me.v, e, me.from); else { ox = me.from[0] * (1 - e); oy = me.from[1] * (1 - e); } hold(); if (last) draw(last); if (f < 1) requestAnimationFrame(step); else me.done?.();
    }; requestAnimationFrame(step); return new Promise(k => me.done = k);
  }
  function centre(v, e, from) { ox = oy = 0; const p = spot(v), x = from ? from[0] + (W / 2 - from[0]) * e : W / 2, y = from ? from[1] + (H / 2 - from[1]) * e : H / 2; ox = x - p.x; oy = y - p.y; hold(); }
  const at = (time, site) => { mat = Night.enu(time, site); };
  let due = false; const again = () => { if (last && !due) { due = true; requestAnimationFrame(() => { due = false; draw(last); }); } };
  return { init, load, forNight, draw, resize, near, scale, pan, face, twist, reset, glide, at, again, moon, mark, get zoom() { return zoom; }, get turned() { return turned; } };
})(Night);
