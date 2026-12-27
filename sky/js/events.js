/* Things worth marking on a calendar, worked out for one place. Astronomy Engine does the eclipses, oppositions and Jupiter's moons;
   shower peaks, rates and radiants are from the International Meteor Organization's 2027 calendar. No page code here, so Node can test it. */
const Events = ((A, Night, Rate) => {
  const DAY = 864e5, rad = Math.PI / 180, MIN = 6e4;
  /* name, Sun's longitude at the peak (2000), right ascension, declination, population index, hourly rate, how sharp the peak is */
  const SHOWERS = [['Quadrantids', 283.15, 230, 49, 2.1, 80, 1.8], ['Lyrids', 32.32, 271, 34, 2.1, 18, .22], ['Eta Aquariids', 45.5, 338, -1, 2.4, 50, .08], ['Southern Delta Aquariids', 128, 340, -16, 2.5, 25, .08], ['Alpha Capricornids', 128, 307, -10, 2.5, 5, .04],
    ['Perseids', 140, 48, 58, 2.2, 110, .2], ['Aurigids', 158.6, 91, 39, 2.5, 6, .2], ['September Epsilon Perseids', 166.7, 48, 40, 2.5, 8, .15], ['Draconids', 195.4, 263, 56, 2.6, 5, .5], ['Orionids', 208, 95, 16, 2.5, 20, .12], ['Southern Taurids', 223, 52, 15, 2.3, 7, .03], ['Northern Taurids', 230, 58, 22, 2.3, 5, .03],
    ['Leonids', 235.27, 152, 22, 2.5, 15, .39], ['Geminids', 262.2, 112, 33, 2.6, 150, .39], ['Ursids', 270.7, 217, 76, 2.8, 10, .6]];
  const NAMES = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];
  /* what the Moon passes: name, id of the object to show, position in 2000, how near counts */
  const MARKS = [['the Pleiades', 'M45', 56.75, 24.12, 3], ['the Beehive Cluster', 'M44', 130.1, 19.67, 3], ['Aldebaran', null, 68.98, 16.51, 2], ['Regulus', null, 152.09, 11.97, 2], ['Spica', null, 201.3, -11.16, 2], ['Antares', null, 247.35, -26.43, 2]];

  const sep = (a, b) => Math.acos(Math.max(-1, Math.min(1, Night.dot(a, b)))) / rad;
  const dateOf = (t, tz) => { const p = Night.parts(new Date(t - DAY / 2), tz); return [p.year, p.month, p.day]; };      // the evening a moment belongs to
  const shift = (d, k) => { const x = new Date(Date.UTC(d[0], d[1] - 1, d[2] + k)); return [x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()]; };
  const faintest = mu => 7.93 - 5 * Math.log10(10 ** (4.316 - mu / 5) + 1);                                               // faintest star by eye under a sky this bright

  function showers(site, from, get, days = 370) {
    const out = [], y = Night.parts(new Date(from), 'UTC').year + .5;
    for (const [name, lon, ra, de, r, zhr, B] of SHOWERS) {
      const p = A.SearchSunLongitude((lon + .013969 * (y - 2000)) % 360, new Date(from - 2 * DAY), 372); if (!p || p.date - from > days * DAY) continue;
      let best = null; const v0 = Night.vec(ra, de), d0 = dateOf(+p.date, site.tz);
      for (const k of [-1, 0, 1]) {
        const n = get(shift(d0, k)), v = Night.turn(n.rot, v0);
        for (let i = 0; i <= n.n; i += 3) {
          if (n.sun[i] > -12) continue; const t = n.t(i), h = Night.altaz(n.mats[i], v); if (h.alt < 10) continue; const x = zhr * 10 ** (-B * Math.abs(t - p.date) / DAY * .9856) * Math.sin(h.alt * rad);
          const sky = Rate.mu(Rate.lum(Rate.townAt(site.sky, 50)) + Rate.moonlight(n.moon[i], 50, 70)), dark = Rate.mu(Rate.lum(21.6) + Rate.moonlight(n.moon[i], 50, 70)), here = x * r ** (faintest(sky) - 6.5), far = x * r ** (faintest(dark) - 6.5);
          if (!best || here > best.here) best = { here, far, t: +t, az: h.az, alt: h.alt, n, moon: n.moon[i].alt > 0 };
        }
      }
      if (best && best.t > from - DAY / 2) out.push({ type: 'meteors', name, peak: +p.date, t: best.t, date: best.n.date, here: best.here, far: best.far, az: best.az, moon: best.moon, lit: best.n.lit, rate: zhr, big: zhr >= 50 });
    }
    return out;
  }

  function eclipses(site, from, get, days = 400) {
    const out = [], obs = new A.Observer(site.lat, site.lon, 0);
    for (let e = A.SearchLunarEclipse(new Date(from - DAY)); e.peak.date - from < days * DAY; e = A.NextLunarEclipse(e.peak)) {
      const semi = (e.kind === 'penumbral' ? e.sd_penum : e.sd_partial) * MIN, t = +e.peak.date, up = []; for (let k = -semi; k <= semi; k += 5 * MIN) if (Night.body('Moon', new Date(t + k), obs).alt > 3 && Night.body('Sun', new Date(t + k), obs).alt < 0) up.push(t + k);
      if (up.length < 3 || up.at(-1) < from) continue; const best = up.reduce((a, b) => Math.abs(b - t) < Math.abs(a - t) ? b : a);
      out.push({ type: 'eclipse', of: 'Moon', kind: e.kind, t: best, t0: up[0], t1: up.at(-1), date: dateOf(best, site.tz), cover: e.obscuration, id: 'Moon', big: e.kind !== 'penumbral' });
    }
    const s = A.SearchLocalSolarEclipse(new Date(from - DAY), obs); if (s && s.peak.time.date - from < days * DAY && s.peak.time.date > from) out.push({ type: 'eclipse', of: 'Sun', kind: s.kind, t: +s.peak.time.date, t0: +s.partial_begin.time.date, t1: +s.partial_end.time.date, cover: s.obscuration, big: true, day: true, date: (p => [p.year, p.month, p.day])(Night.parts(s.peak.time.date, site.tz)) });
    return out;
  }

  /* the closest the two come on one night while both are up in a dark sky */
  function closest(n, a, b, low, step = 5) {
    let best = null; for (let i = 0; i <= n.n; i += step) { if (n.sun[i] > -5) continue; const t = n.t(i), p = a(t, n, i), q = b(t, n, i); if (p.alt < low || q.alt < low) continue; const s = sep(p.v, q.v); if (!best || s < best.sep) best = { sep: s, t: +t, alt: Math.min(p.alt, q.alt), i }; } return best;
  }
  const planet = name => (t, n) => Night.body(name, t, n.obs), moonOf = (t, n, i) => n.moon[i], fixed = (ra, de) => (t, n, i) => { const v = Night.turn(n.rot, Night.vec(ra, de)); return { v, alt: Night.altaz(n.mats[i], v).alt }; };
  function pairs(site, from, get, nights) {
    const out = [], near = [];
    for (const n of nights) for (const [name, id, f, lim] of [...NAMES.map(p => [p, p, planet(p), p === 'Uranus' || p === 'Neptune' ? 1.5 : 5]), ...MARKS.map(([m, id, ra, de, lim]) => [m, id, fixed(ra, de), lim])]) {
      const mid = n.n >> 1, q = f(n.t(mid), n, mid); if (sep(q.v, n.moon[mid].v) > lim + 5) continue;
      const c = closest(n, moonOf, f, 6); if (c && c.sep < lim) near.push({ type: 'pair', a: 'Moon', b: name, id: id || 'Moon', ...c, date: n.date, key: name, lit: n.lit, covers: c.sep < .25 && !name.startsWith('the ') });
    }
    for (const x of near) if (!near.some(y => y !== x && y.key === x.key && Math.abs(y.t - x.t) < 3 * DAY && y.sep < x.sep)) out.push(x);
    const dirs = [], t0 = from - DAY; for (let d = 0; d <= 372; d++) { const t = new Date(t0 + d * DAY); dirs.push(NAMES.map(p => { const v = A.GeoVector(p, t, true), l = Math.hypot(v.x, v.y, v.z); return [v.x / l, v.y / l, v.z / l]; })); }
    for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) for (let d = 1; d < 372; d++) {
      const s = k => sep(dirs[k][i], dirs[k][j]), x = s(d); if (x > 3 || x > s(d - 1) || x >= s(d + 1)) continue; let best = null;
      for (const k of [-1, 0, 1]) { const n = get(shift(dateOf(t0 + d * DAY, site.tz), k)), c = closest(n, planet(NAMES[i]), planet(NAMES[j]), 6, 3); if (c && (!best || c.sep < best.sep)) best = { ...c, date: n.date }; }
      const lim = i < 5 && j < 5 ? 2 : 1; if (best && best.sep < lim && best.t > from - DAY / 2) out.push({ type: 'pair', a: NAMES[i], b: NAMES[j], id: NAMES[j === 6 || j === 5 ? j : i], ...best, big: best.sep < 1 });
    }
    return out;
  }

  /* Jupiter's moons: where each shadow falls, seen from the Sun, in Jupiter radii */
  function shadows(date) {
    const g = A.GeoVector('Jupiter', date, true), back = A.MakeTime(date).AddDays(-Math.hypot(g.x, g.y, g.z) / 173.1446326846693), h = A.HelioVector('Jupiter', back), l = Math.hypot(h.x, h.y, h.z), z = [h.x / l, h.y / l, h.z / l];
    const jm = A.JupiterMoons(back), p = A.RotationAxis('Jupiter', back).north, pole = [p.x, p.y, p.z], u = Night.dot(pole, z), nv = pole.map((x, i) => x - u * z[i]), nl = Math.hypot(...nv), n = nv.map(x => x / nl), e = [n[1] * z[2] - n[2] * z[1], n[2] * z[0] - n[0] * z[2], n[0] * z[1] - n[1] * z[0]], R = 71492 / 149597870.7;
    return ['io', 'europa', 'ganymede', 'callisto'].map(k => { const m = [jm[k].x, jm[k].y, jm[k].z]; return { n: k[0].toUpperCase() + k.slice(1), on: Night.dot(m, z) < 0 && Math.hypot(Night.dot(m, e) / R, Night.dot(m, n) / R / .935) < 1 }; });
  }
  function jupiter(nights, from) {
    const out = [];
    for (const n of nights) {
      const mid = Night.body('Jupiter', n.t(n.n >> 1), n.obs); if (Math.abs(90 - Math.abs(n.site.lat - mid.de)) < 15) continue; const runs = {};
      for (let i = 0; i <= n.n; i++) {
        if (n.sun[i] > -5) continue; const t = n.t(i), alt = Night.body('Jupiter', t, n.obs).alt; if (alt < 15) continue;
        for (const s of shadows(t)) if (s.on) (runs[s.n] ??= []).push(+t);
      }
      const edge = (name, a, b) => { for (let k = 0; k < 9; k++) { const m = (a + b) / 2; if (shadows(new Date(m)).find(s => s.n === name).on) a = m; else b = m; } return (a + b) / 2; };      // a is on the disc, b is not
      const list = Object.entries(runs).flatMap(([name, r]) => { const cuts = []; for (const t of r) { const c = cuts.at(-1); if (c && t - c[1] < n.dt * 1.5) c[1] = t; else cuts.push([t, t]); } return cuts.map(c => { const o = t => shadows(new Date(t)).find(s => s.n === name).on, a = c[0] - n.dt, b = c[1] + n.dt; return { name, whole0: !o(a), whole1: !o(b), t0: o(a) ? c[0] : edge(name, c[0], a), t1: o(b) ? c[1] : edge(name, c[1], b) }; }); }).filter(x => x.t1 > from && x.t1 - x.t0 > 15 * MIN);
      for (const x of list) { const two = list.find(y => y !== x && Math.min(x.t1, y.t1) - Math.max(x.t0, y.t0) > 5 * MIN); out.push({ type: 'jupiter', ...x, t: Math.max(from, (x.t0 + x.t1) / 2), date: n.date, id: 'Jupiter', two: two && two.name, both: two && [Math.max(x.t0, two.t0), Math.min(x.t1, two.t1)], big: !!two }); }
    }
    return out;
  }

  function planets(site, from, days = 370) {
    const out = [], at = new Date(from - 3 * DAY);
    for (const p of ['Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune']) { const t = A.SearchRelativeLongitude(p, 0, at); if (t.date - from < days * DAY && t.date - from > -DAY) { const g = A.GeoVector(p, t, true); out.push({ type: 'planet', what: 'opposition', name: p, id: p, t: +t.date, date: dateOf(+t.date, site.tz), size: Night.arcsec(p, Math.hypot(g.x, g.y, g.z)), big: p === 'Mars' || p === 'Jupiter' || p === 'Saturn' }); } }
    for (const p of ['Venus', 'Mercury']) for (let e = A.SearchMaxElongation(p, at); e.time.date - from < days * DAY; e = A.SearchMaxElongation(p, new Date(+e.time.date + 5 * DAY))) if (e.time.date - from > -DAY) out.push({ type: 'planet', what: 'elongation', name: p, id: p, t: +e.time.date, date: dateOf(+e.time.date, site.tz), away: e.elongation, side: e.visibility });
    return out;
  }
  return { SHOWERS, showers, eclipses, pairs, shadows, jupiter, planets, dateOf, shift };
})(typeof Astronomy !== 'undefined' ? Astronomy : require('astronomy-engine'), typeof Night !== 'undefined' ? Night : require('./night.js'), typeof Rate !== 'undefined' ? Rate : require('./rate.js'));
if (typeof module !== 'undefined') module.exports = Events;
