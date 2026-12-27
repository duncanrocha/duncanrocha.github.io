// Writes positions and times from the page's own code, for tests/check.py to compare with JPL DE421. Run: NODE_PATH=<node_modules> node dump.cjs > out.json
const N = require('../../js/night.js'), fs = require('fs'), d = JSON.parse(fs.readFileSync(__dirname + '/../../data/dso.json'));
const sites = [{ lat: 39.74, lon: -104.99, tz: 'America/Denver', sky: 19.3 }, { lat: -33.87, lon: 151.21, tz: 'Australia/Sydney', sky: 19.3 }, { lat: 51.48, lon: 0, tz: 'Europe/London', sky: 19.3 }];
const pick = d.filter((o, i) => /^M\d/.test(o.id) || i % 40 === 0), out = [];
for (const s of sites) for (const [y, m, q] of [[2026, 12, 27], [2027, 3, 14], [2027, 6, 21], [2028, 9, 1]]) {
  const n = N.build(s, y, m, q), pos = [], rs = [], A = require('astronomy-engine');
  for (const i of [0, n.n >> 2, n.n >> 1, n.n]) {
    const t = +n.t(i); for (const b of ['Sun', ...N.PLANETS]) { const p = N.body(b, new Date(t), n.obs); pos.push([b, t, p.alt, p.az]); }
    for (const o of pick) { const h = N.altaz(n.mats[i], N.turn(n.rot, N.vec(o.ra, o.de))); pos.push([o.id, t, h.alt, h.az, o.ra, o.de]); }
  }
  for (const o of pick) { const r = N.riseset(N.turn(n.rot, N.vec(o.ra, o.de)), n); if (r.rise) rs.push([o.id, o.ra, o.de, +r.rise, +r.transit, +r.set]); }
  const bodies = []; for (const b of N.PLANETS) for (const k of [1, -1]) { const x = A.SearchRiseSet(b, n.obs, k, n.start, 1); if (x) bodies.push([b, k, +x.date]); }
  out.push({ s, y, m, q, start: +n.start, end: +n.end, astro: n.astro && n.astro.map(Number), naut: n.naut && n.naut.map(Number), pos, rs, bodies, lit: n.lit, mid: +n.t(n.n >> 1) });
}
console.log(JSON.stringify(out));
