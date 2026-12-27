/* How good each night looks: clouds, Moon, wind. No page code here, so Node can test it.
   A forecast w has times t[] (ms) and, for each, c cloud cover in percent, T temperature in C, h humidity in percent,
   g gusts and j wind near 10 km up, both in km/h. Any of them but c can be missing. */
const Week = ((Night, Rate) => {
  const HALF = 18e5, clamp = x => Math.min(1, Math.max(0, x)), mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  function at(w, k, t) {                                         // straight line between the two forecast hours around t
    const s = w[k]; if (!s || !(t >= w.t[0])) return null; let i = 1; while (i < w.t.length && w.t[i] < t) i++; if (i >= w.t.length) return null;
    const a = s[i - 1], b = s[i]; return a == null || b == null ? null : a + (b - a) * (t - w.t[i - 1]) / (w.t[i] - w.t[i - 1]);
  }
  /* What the Moon costs: how much it brightens the sky halfway up and a quarter turn away, over this place's own town lights. */
  function moonCost(site, moon) { const town = Rate.lum(Rate.townAt(site.sky, 50)), d = 2.5 * Math.log10(1 + Rate.moonlight(moon, 50, 80) / town); return .65 * (1 - 10 ** (-.52 * d)); }

  function look(n, w, from = 0) {
    const site = n.site, span = (n.astro || n.naut || [n.start, n.end]).map(Number), a = Math.max(span[0], from), b = span[1], pts = [];
    for (let t = a; t <= b; t += HALF) {
      const moon = n.moon[Math.min(n.n, Math.max(0, Math.round((t - n.start) / n.dt)))], c = w && at(w, 'c', t), g = w && at(w, 'g', t);
      pts.push({ t, moon: 1 - moonCost(site, moon), c, j: w && at(w, 'j', t), v: c == null ? null : clamp((85 - c) / 75) * (1 - moonCost(site, moon)) * (g > 30 ? 1 - .4 * clamp((g - 30) / 30) : 1) });
    }
    const r = { a, b, pts, dark: mean(pts.map(p => p.moon)), known: pts.length > 0 && pts.every(p => p.c != null), score: null, window: null, clear: null, cloud: null };
    if (!w) return r;
    const day = []; for (let t = +n.start; t <= n.end; t += HALF) day.push(t); const all = k => day.map(t => at(w, k, t)).filter(x => x != null), T = all('T'), h = all('h'), g = all('g');
    r.low = T.length ? Math.min(...T) : null; r.gust = g.length ? Math.max(...g) : null; r.dew = h.length ? h.filter(x => x >= 88).length >= 4 : null;
    if (!r.known) return r;
    r.cloud = mean(pts.map(p => p.c)); const js = pts.map(p => p.j).filter(x => x != null); r.jet = mean(js);
    const runs = (ok) => { const out = []; let s = null; for (const p of [...pts, null]) { if (p && ok(p)) { s ??= [p.t, p.t]; s[1] = p.t; } else if (s) { out.push(s); s = null; } } return out.sort((x, y) => (y[1] - y[0]) - (x[1] - x[0]))[0] || null; };
    r.clear = runs(p => p.c <= 30);
    const v = pts.map(p => p.v), k = Math.min(5, v.length); let top = 0; for (let i = 0; i + k <= v.length; i++) top = Math.max(top, mean(v.slice(i, i + k)));      // the best two hours count most
    r.score = 10 * (.7 * top + .3 * mean(v)); const peak = Math.max(...v);
    if (peak >= .3) r.window = runs(p => p.v >= .8 * peak && p.c <= 50);
    if (r.window && r.window[1] - r.window[0] < 2 * HALF) r.window = null;
    return r;
  }
  return { at, look, moonCost };
})(typeof Night !== 'undefined' ? Night : require('./night.js'), typeof Rate !== 'undefined' ? Rate : require('./rate.js'));
if (typeof module !== 'undefined') module.exports = Week;
