/* The space station: when it crosses the night sky, and where. Orbit model SGP4 from satellite.js. No page code here, so Node can test it. */
const Iss = ((A, S, Night) => {
  const DAY = 864e5, EARTH = 6378.137, AU = 149597870.7;
  function load(d) { const r = S.twoline2satrec(d.l1, d.l2); return { r, epoch: (r.jdsatepoch - 2440587.5) * DAY }; }
  const age = (s, t = Date.now()) => (t - s.epoch) / DAY;
  function at(s, site, date) {
    const p = S.propagate(s.r, date).position; if (!p) return null;
    const g = S.gstime(date), look = S.ecfToLookAngles({ latitude: site.lat * Math.PI / 180, longitude: site.lon * Math.PI / 180, height: .1 }, S.eciToEcf(p, g)), alt = look.elevation * 180 / Math.PI;
    return { t: +date, p, alt, az: (look.azimuth * 180 / Math.PI + 360) % 360, range: look.rangeSat, g };
  }
  /* in sunlight or in the Earth's shadow, and how bright: -1.8 at 1000 km when half lit */
  function light(q, sun, site) {
    const p = [q.p.x, q.p.y, q.p.z], along = Night.dot(p, sun), off = Math.hypot(...p.map((x, i) => x - along * sun[i])); q.lit = along > 0 || off > EARTH + 12;
    const f = site.lat * Math.PI / 180, th = q.g + site.lon * Math.PI / 180, me = [Math.cos(f) * Math.cos(th), Math.cos(f) * Math.sin(th), Math.sin(f)].map(x => x * 6371), to = p.map((x, i) => me[i] - x), l = Math.hypot(...to);
    const B = Math.acos(Math.max(-1, Math.min(1, -Night.dot(to, sun) / l))), b = B; q.mag = -1.8 - 15 + 5 * Math.log10(q.range) - 2.5 * Math.log10(Math.max(1e-3, Math.sin(Math.PI - b) + b * Math.cos(Math.PI - b)));
    return q;
  }
  const sunAt = (date, rot) => { const v = A.GeoVector('Sun', date, false), l = Math.hypot(v.x, v.y, v.z); return Night.turn(rot, [v.x / l, v.y / l, v.z / l]); };

  /* Crossings of one night that can be seen: high enough, lit by the Sun, and the sky dark enough */
  function passes(s, n) {
    const site = n.site, out = [], sun = sunAt(new Date((+n.start + +n.end) / 2), n.rot), dark = t => { const x = Math.min(n.n - 1e-6, Math.max(0, (t - n.start) / n.dt)), i = Math.floor(x); return n.sun[i] + (n.sun[i + 1] - n.sun[i]) * (x - i); };
    let run = null; const add = () => {
      if (run && run.length > 3) {
        const see = run.filter(q => q.alt >= Math.max(10, Night.horizon(site, q.az)) && q.lit && dark(q.t) < -4);
        if (see.length > 6) { const top = see.reduce((a, b) => b.alt > a.alt ? b : a), a = see[0], b = see.at(-1), end = run[run.indexOf(b) + 1]; if (top.alt >= 20) out.push({ t0: a.t, t1: b.t, top, a, b, fades: !!end && !end.lit && end.alt > 10, begins: run.indexOf(a) > 0 && !run[run.indexOf(a) - 1].lit, mag: Math.min(...see.map(q => q.mag)), track: run, drift: Math.abs(a.t - s.epoch) / DAY }); }
      } run = null;
    };
    for (let t = +n.start; t <= n.end;) {                         // a minute at a time below the horizon, 10 seconds above it
      const q = at(s, site, new Date(t)); if (!q) return [];
      if (q.alt > 0) { if (!run) { run = []; for (let k = t - 6e4; k < t; k += 1e4) { const z = at(s, site, new Date(k)); if (z.alt > 0) run.push(light(z, sun, site)); } } run.push(light(q, sun, site)); t += 1e4; } else { add(); t += 6e4; }
    }
    add(); return out;
  }
  function now(pass, t) {                                        // between two points of a crossing
    const k = pass.track, i = k.findIndex(q => q.t >= t); if (i < 1) return i === 0 && k[0].t - t < 1e4 ? k[0] : null; const a = k[i - 1], b = k[i], f = (t - a.t) / (b.t - a.t); let d = b.az - a.az; d -= 360 * Math.round(d / 360);
    return { t, alt: a.alt + (b.alt - a.alt) * f, az: (a.az + d * f + 360) % 360, lit: a.lit, mag: a.mag };
  }
  return { load, age, at, passes, now, OLD: 10, LOOSE: 4 };
})(typeof Astronomy !== 'undefined' ? Astronomy : require('astronomy-engine'), typeof satellite !== 'undefined' ? satellite : require('./satellite.min.js'), typeof Night !== 'undefined' ? Night : require('./night.js'));
if (typeof module !== 'undefined') module.exports = Iss;
