/* Where everything is on one night, from one place. No page code here, so Node can test it.
   Sun, Moon and planets: Astronomy Engine. Fixed objects: precession, nutation and sidereal time from the same library. */
const Night = ((A, Rate) => {
  const rad = Math.PI / 180, STEP = 5;                          // minutes between samples
  const PLANETS = ['Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];
  const KM = { Moon: 3474.8, Mercury: 4879, Venus: 12104, Mars: 6792, Jupiter: 142984, Saturn: 120536, Uranus: 51118, Neptune: 49528 };
  const SUNLIMIT = { Moon: 0, Venus: -3, Mercury: -4, Mars: -6, Jupiter: -5, Saturn: -6, Uranus: -12, Neptune: -12 };
  const DEEPLIMIT = -12;                                         // the Sun this low before faint objects are worth a look
  const refract = alt => alt > -2 ? A.Refraction('normal', alt) : 0;

  /* clock: what a wall clock at the place shows */
  const fmts = {};
  const parts = (d, tz) => {
    const f = fmts[tz] ??= new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    const o = {}; for (const p of f.formatToParts(d)) o[p.type] = +p.value; return o;
  };
  function wall(y, m, d, h, tz) {                                // the moment a wall clock there shows this
    const want = Date.UTC(y, m - 1, d, h); let t = want;
    for (let i = 0; i < 3; i++) { const p = parts(new Date(t), tz); t += want - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second); }
    return new Date(t);
  }

  const vec = (ra, de) => [Math.cos(de * rad) * Math.cos(ra * rad), Math.cos(de * rad) * Math.sin(ra * rad), Math.sin(de * rad)];
  const turn = (m, v) => [0, 1, 2].map(i => m[0][i] * v[0] + m[1][i] * v[1] + m[2][i] * v[2]);
  const ofDate = date => A.Rotation_EQJ_EQD(new A.AstroTime(date)).rot;
  const radec = v => ({ ra: (Math.atan2(v[1], v[0]) / rad + 360) % 360, de: Math.asin(Math.max(-1, Math.min(1, v[2]))) / rad });

  /* rows of the matrix that takes a vector (equator of date) to east, north, up */
  function enu(date, site) {
    const th = (A.SiderealTime(date) * 15 + site.lon) * rad, f = site.lat * rad, s = Math.sin(th), c = Math.cos(th), sf = Math.sin(f), cf = Math.cos(f);
    return [[-s, c, 0], [-sf * c, -sf * s, cf], [cf * c, cf * s, sf]];
  }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function altaz(m, v) {
    const e = dot(m[0], v), n = dot(m[1], v), u = dot(m[2], v), t = Math.asin(Math.max(-1, Math.min(1, u))) / rad;
    return { alt: t + refract(t), az: (Math.atan2(e, n) / rad + 360) % 360 };
  }
  function horizon(site, az) {                                   // trees and roofs: eight heights, joined smoothly
    const h = site.trees; if (!h) return 0;
    const x = az / 45, i = Math.floor(x) % 8, f = x - Math.floor(x); return h[i] * (1 - f) + h[(i + 1) % 8] * f;
  }
  const floor = (site, az) => Math.max(site.low ?? 10, horizon(site, az));

  function body(name, date, obs) {
    const eq = A.Equator(name, date, obs, true, true), h = A.Horizon(date, obs, eq.ra, eq.dec, 'normal');
    return { alt: h.altitude, az: h.azimuth, ra: eq.ra * 15, de: eq.dec, dist: eq.dist, v: vec(eq.ra * 15, eq.dec) };
  }
  const arcsec = (name, au) => KM[name] / (au * 149597870.7) / rad * 3600;

  /* The night that starts on this date at the place */
  function build(site, y, mo, d) {
    const obs = new A.Observer(site.lat, site.lon, 0), noon = wall(y, mo, d, 12, site.tz), day = 864e5;
    const find = (dir, alt, from) => { const r = alt === null ? A.SearchRiseSet('Sun', obs, dir, from, 1) : A.SearchAltitude('Sun', obs, dir, from, 1, alt); return r && r.date; };
    const noonAlt = body('Sun', noon, obs).alt, sets = find(-1, null, noon), mid = new Date(+noon + day / 2);
    let start = sets, end = sets && find(1, null, sets);
    if (!sets && noonAlt < 0) { start = find(-1, -6, noon) || new Date(+noon + 36e5); end = find(1, -6, start) || new Date(+noon + day - 36e5); }   // the Sun never rises
    if (!start || !end || end - noon > day * 1.2) { start = new Date(+noon + day / 4); end = new Date(+noon + day * 3 / 4); }
    const night = { site, obs, start, end, date: [y, mo, d], polar: !sets && noonAlt > 0 ? 'day' : !sets ? 'night' : '' };
    for (const [k, a] of [['civil', -6], ['naut', -12], ['astro', -18]]) {
      const s = find(-1, a, noon), e = s && find(1, a, s);
      night[k] = s && e && s < end && e <= end ? [s, e] : null;
    }
    const n = Math.max(2, Math.round((end - start) / 6e4 / STEP)), dt = (end - start) / n;
    night.n = n; night.dt = dt; night.t = i => new Date(+start + i * dt);
    night.frac = t => (t - start) / (end - start);
    const m = ofDate(mid), mats = night.mats = [], sun = night.sun = [], moon = night.moon = [];
    night.rot = m;
    for (let i = 0; i <= n; i++) {
      const t = night.t(i); mats.push(enu(t, site)); sun.push(body('Sun', t, obs).alt); moon.push(body('Moon', t, obs));
    }
    const ph = A.MoonPhase(mid); night.phase = ph; night.lit = A.Illumination('Moon', mid).phase_fraction;
    for (const o of moon) o.phase = 180 - Math.abs(ph > 180 ? 360 - ph : ph);
    const edge = dir => { const r = A.SearchRiseSet('Moon', obs, dir, start, (end - start) / day); return r && r.date; };
    night.moonrise = edge(1); night.moonset = edge(-1);
    return night;
  }

  /* Stretches when the object clears the trees and the sky is dark enough. ok[i] true or false; clear[i] degrees above the trees. */
  function spans(night, ok, clear) {
    const out = [], cut = (i, j) => {                             // the crossing between two samples
      const a = clear[i], b = clear[j]; return a * b < 0 ? +night.t(i) + (a / (a - b)) * (j - i) * night.dt : null;
    };
    for (let i = 0, s = -1; i <= night.n + 1; i++) {
      if (i <= night.n && ok[i]) { if (s < 0) s = i; continue; }
      if (s >= 0) {
        const a = s > 0 && cut(s - 1, s), b = i <= night.n && cut(i - 1, i);
        out.push([new Date(a || night.t(s)), new Date(b || night.t(i - 1)), s, i - 1]); s = -1;
      }
    }
    return out.filter(x => x[1] - x[0] > 6e5);
  }

  /* Adds to an object: alt[], az[], rate[] (per sample), spans, best {i, score, ...} for the night */
  function fixed(o, night, scope, vs) {
    const { site, n, mats, sun, moon } = night, v = o.eqd = turn(night.rot, o.vec ??= vec(o.ra, o.de));
    const r = { o, v, spans: [], best: null, rate: null };
    const top = 90 - Math.abs(site.lat - Math.asin(v[2]) / rad); r.top = top;
    if (top < (site.low ?? 10)) return r;
    const ok = [], clear = [], alt = [], az = [], rate = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++) {
      const h = altaz(mats[i], v); alt.push(h.alt); az.push(h.az);
      clear.push(h.alt - floor(site, h.az)); ok.push(clear[i] > 0 && sun[i] < DEEPLIMIT);
    }
    r.spans = spans(night, ok, clear); r.alt = alt; r.az = az;
    if (!r.spans.length) return r;
    let last = 0, li = -9;
    for (const [, , a, b] of r.spans) for (let i = a; i <= b; i++) {
      if (i - li >= 3 || i === b || i === a) {
        const at = { alt: alt[i], sun: sun[i], moon: moon[i], sep: Math.acos(Math.max(-1, Math.min(1, dot(v, moon[i].v)))) / rad };
        const q = Rate.deep(o, at, site, vs, scope); last = q ? q.score : 0; li = i;
        const pick = q ? q.m : alt[i] / 100 - 20;                  // no brightness known: highest is best
        if (!r.best || pick > r.best.pick + 1e-6) r.best = { i, pick, score: last, at, q };
      }
      rate[i] = last;
    }
    r.rate = rate; return r;
  }
  function planet(name, night, scope) {
    const { site, n, sun, obs, moon } = night, alt = [], az = [], ok = [], clear = [], rate = new Float32Array(n + 1), pos = [];
    for (let i = 0; i <= n; i++) {
      const p = name === 'Moon' ? moon[i] : body(name, night.t(i), obs); pos.push(p); alt.push(p.alt); az.push(p.az);
      clear.push(p.alt - Math.min(floor(site, p.az), Math.max(horizon(site, p.az), 5))); ok.push(clear[i] > 0 && sun[i] < SUNLIMIT[name]);
    }
    const size = arcsec(name, pos[n >> 1].dist), ill = A.Illumination(name, night.t(n >> 1));
    const o = { id: name, n: name === 'Moon' ? 'The Moon' : name, k: 'p', t: name === 'Moon' ? 'Moon' : 'Planet', w: size / 60, v: +ill.mag.toFixed(1), lit: ill.phase_fraction, ring: ill.ring_tilt };
    const r = { o, pos, alt, az, spans: spans(night, ok, clear), best: null, rate: null, v: pos[n >> 1].v };
    for (const [, , a, b] of r.spans) for (let i = a; i <= b; i++) {
      const q = Rate.planet(name, size, alt[i], scope, false, sun[i]); rate[i] = q.score;
      if (!r.best || q.score > r.best.score + .001 || (q.score > r.best.score - .001 && alt[i] > alt[r.best.i])) r.best = { i, score: q.score, at: { alt: alt[i], sun: sun[i] }, q };
    }
    r.rate = r.best && rate; return r;
  }

  /* Comets: an orbit around the Sun from the Minor Planet Center's numbers. One formula for ellipses, parabolas and hyperbolas. */
  const K2 = 0.01720209895 ** 2, TILT = 23.4392911 * rad;
  function stumpff(z) {
    if (Math.abs(z) < 1e-3) return [1 - z / 2 + z * z / 24, 1 - z / 6 + z * z / 120, .5 - z / 24 + z * z / 720, 1 / 6 - z / 120 + z * z / 5040];
    const s = Math.sqrt(Math.abs(z)), c = z > 0 ? Math.cos(s) : Math.cosh(s), n = z > 0 ? Math.sin(s) : Math.sinh(s); return [c, n / s, (1 - c) / z, (z > 0 ? s - n : n - s) / s ** 3];
  }
  function orbit(c, jd) {                                        // AU from the Sun, equator of 2000
    const { q, e } = c, dt = jd - c.T, t = Math.abs(dt), b = K2 * (1 - e) / q; let lo = 0, hi = t / q + 1e-9, s = Math.min(hi, Math.cbrt(6 * t / K2) + 1e-9), g;
    for (let i = 0; i < 80; i++) { g = stumpff(b * s * s); const err = q * s * g[1] + K2 * s ** 3 * g[3] - t, r = q * g[0] + K2 * s * s * g[2]; if (err > 0) hi = s; else lo = s; let n = s - err / r; if (!(n > lo && n < hi)) n = (lo + hi) / 2; if (Math.abs(n - s) < 1e-12 * Math.max(1, s)) break; s = n; }
    g = stumpff(b * s * s); const x = q - K2 * s * s * g[2], y = (t - K2 * s ** 3 * g[3]) * Math.sqrt(K2 * (1 + e) / q) * Math.sign(dt);
    const [cw, sw, co, so, ci, si] = [c.w, c.o, c.i].flatMap(a => [Math.cos(a * rad), Math.sin(a * rad)]);
    const X = x * (co * cw - so * sw * ci) + y * (-co * sw - so * cw * ci), Y = x * (so * cw + co * sw * ci) + y * (-so * sw + co * cw * ci), Z = x * sw * si + y * cw * si;
    return [X, Y * Math.cos(TILT) - Z * Math.sin(TILT), Y * Math.sin(TILT) + Z * Math.cos(TILT)];
  }
  function cometAt(c, date) {
    const E = A.HelioVector('Earth', date), jd = +date / 864e5 + 2440587.5 + 69.2 / 86400; let p, d = 0, g;
    for (let i = 0; i < 3; i++) { p = orbit(c, jd - d / 173.1446326846693); g = [p[0] - E.x, p[1] - E.y, p[2] - E.z]; d = Math.hypot(...g); }
    const r = Math.hypot(...p); return { j: g.map(x => x / d), d, r, mag: c.H + 5 * Math.log10(d) + 2.5 * c.k * Math.log10(r) };
  }
  function comet(c, night, scope, vs) {
    const { site, n, mats, sun, moon } = night, ends = [0, 1].map(i => cometAt(c, night.t(i * n))), mid = cometAt(c, night.t(n / 2)), pos = [], alt = [], az = [], ok = [], clear = [], rate = new Float32Array(n + 1);
    const o = { id: c.n, n: c.n, k: 'm', t: 'Comet', v: +mid.mag.toFixed(1), w: +Math.min(60, 4.6 / mid.d).toFixed(1), far: mid.d };       // a glow 200,000 km wide, typical
    for (let i = 0; i <= n; i++) {
      const f = i / n, m = ends[0].j.map((x, k) => x * (1 - f) + ends[1].j[k] * f), l = Math.hypot(...m), v = turn(night.rot, m.map(x => x / l)), h = altaz(mats[i], v);
      pos.push({ v }); alt.push(h.alt); az.push(h.az); clear.push(h.alt - floor(site, h.az)); ok.push(clear[i] > 0 && sun[i] < DEEPLIMIT);
    }
    const r = { o, pos, alt, az, v: pos[n >> 1].v, spans: spans(night, ok, clear), best: null, rate, top: 90 };
    for (const [, , a, b] of r.spans) for (let i = a; i <= b; i++) {
      const at = { alt: alt[i], sun: sun[i], moon: moon[i], sep: Math.acos(Math.max(-1, Math.min(1, dot(pos[i].v, moon[i].v)))) / rad }, q = Rate.deep(o, at, site, vs, scope);
      rate[i] = q.score; if (!r.best || q.m > r.best.q.m + 1e-6) r.best = { i, score: q.score, at, q };
    }
    return r;
  }

  /* Rise, highest and set for a fixed object: the ones around this night */
  function riseset(v, night) {
    const { site } = night, { ra, de } = radec(v), f = site.lat * rad, mid = +night.start + (night.end - night.start) / 2;
    let ha = ra - site.lon - A.SiderealTime(new Date(mid)) * 15; ha = ((ha % 360) + 540) % 360 - 180;       // degrees until it crosses the meridian
    const tr = mid + ha / 360.98564736629 * 864e5, c = (Math.sin(-.5667 * rad) - Math.sin(f) * Math.sin(de * rad)) / (Math.cos(f) * Math.cos(de * rad));
    if (c <= -1) return { up: 'always', transit: new Date(tr) }; if (c >= 1) return { up: 'never' };
    const h = Math.acos(c) / rad / 360.98564736629 * 864e5; return { rise: new Date(tr - h), transit: new Date(tr), set: new Date(tr + h) };
  }

  /* The middle of each month without a Moon: hours it is well placed, and the best rating */
  function year(o, site, scope, vs, y0) {
    const out = [];
    for (let m = 1; m <= 12; m++) {
      const mid = wall(y0, m, 15, 24, site.tz), obs = new A.Observer(site.lat, site.lon, 0), rot = ofDate(mid), v = o.k === 'p' ? null : turn(rot, vec(o.ra, o.de));
      let hours = 0, best = 0;
      for (let i = -16; i <= 16; i++) {
        const t = new Date(+mid + i * 18e5), s = body('Sun', t, obs).alt; if (s > (o.k === 'p' ? SUNLIMIT[o.id] : DEEPLIMIT)) continue;
        const p = o.k === 'p' ? body(o.id, t, obs) : altaz(enu(t, site), v); if (p.alt < floor(site, p.az)) continue;
        hours += .5; const q = o.k === 'p' ? Rate.planet(o.id, arcsec(o.id, p.dist), p.alt, scope, false, s) : Rate.deep(o, { alt: p.alt, sun: s, moon: null, sep: 90 }, site, vs, scope);
        if (q) best = Math.max(best, q.score);
      }
      out.push({ hours, best });
    }
    return out;
  }

  function moons(date) {                                          // Jupiter's four, in Jupiter radii: x toward west, y toward north
    const j = A.GeoVector('Jupiter', date, true), d = Math.hypot(j.x, j.y, j.z), jm = A.JupiterMoons(A.MakeTime(date).AddDays(-d / 173.1446326846693));
    const z = [j.x / d, j.y / d, j.z / d], e = (() => { const q = [-z[1], z[0], 0], l = Math.hypot(...q); return q.map(k => k / l); })(), n = [z[1] * e[2] - z[2] * e[1], z[2] * e[0] - z[0] * e[2], z[0] * e[1] - z[1] * e[0]];
    const R = 71492 / 149597870.7;
    return ['io', 'europa', 'ganymede', 'callisto'].map(k => { const p = [jm[k].x, jm[k].y, jm[k].z]; return { n: k[0].toUpperCase() + k.slice(1), x: -dot(p, e) / R, y: dot(p, n) / R, far: dot(p, z) / R }; });
  }
  return { PLANETS, build, fixed, planet, comet, cometAt, riseset, year, moons, wall, parts, vec, turn, ofDate, enu, altaz, dot, radec, horizon, floor, body, arcsec, refract };
})(typeof Astronomy !== 'undefined' ? Astronomy : require('astronomy-engine'), typeof Rate !== 'undefined' ? Rate : require('./rate.js'));
if (typeof module !== 'undefined') module.exports = Night;
