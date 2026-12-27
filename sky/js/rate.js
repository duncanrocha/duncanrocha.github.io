/* How well an object shows in one telescope, at one moment.
   Detection follows the contrast threshold model of A. Crumey, "Human Contrast Threshold and
   Astronomical Visibility", MNRAS 442, 2600 (2014), arXiv:1405.4209, equations 47 and 77.
   Moonlight follows Krisciunas and Schaefer, PASP 103, 1033 (1991).
   Every brightness is a V magnitude, or V magnitudes per square arcsecond. No page code here, so Node can test it. */
const Rate = (() => {
  const lg = Math.log10, rad = Math.PI / 180;
  const DARK = 21.9;               // a natural, moonless sky overhead
  const PUPIL = 6.5;               // mm, a dark-adapted eye
  const FIELD = 2;                 // real observers need about twice the laboratory contrast
  const K = 0.2;                   // magnitudes lost per airmass

  const lum = mu => 10 ** (-0.4 * (mu - 12.58));            // cd/m2
  const mu = b => 12.58 - 2.5 * lg(b);
  const airmass = alt => { const a = Math.max(alt, 1); return 1 / Math.sin(rad * (a + 244 / (165 + 47 * a ** 1.1))); };  // Pickering 2002

  function threshold(b, area) {     // b in cd/m2, area in steradians, both as the eye sees them
    b = Math.min(Math.max(b, 1e-5), 3.4e-2);
    const x = b ** -0.25, r = (6.505e-4 * x - 8.461e-4) ** 2, c = 7.633e-3 * x - 7.174e-3;
    return ((r / area) ** 0.6 + c ** 0.6) ** (5 / 3);
  }

  const twilight = sun => {         // sky overhead from the Sun alone, a fit in the style of Patat 2006
    if (sun <= -18) return 0;
    const z = Math.min(-sun, 13.3 + 5) ;
    const m = z < 5 ? 11.84 - 1.5 * (5 - z) : 11.84 + 1.518 * (z - 5) - 0.057 * (z - 5) ** 2;
    return Math.max(0, lum(m) - lum(21.95));
  };

  function moonlight(moon, alt, sep) {   // moon: {alt, phase angle in degrees}
    if (!moon || moon.alt <= 0) return 0;
    const X = z => 1 / Math.sqrt(1 - 0.96 * Math.sin(rad * z) ** 2), a = Math.abs(moon.phase);
    const I = 10 ** (-0.4 * (3.84 + 0.026 * a + 4e-9 * a ** 4)), s = Math.max(sep, 5);
    const f = 10 ** 5.36 * (1.06 + Math.cos(rad * s) ** 2) + 10 ** (6.15 - s / 40);
    const nl = f * I * 10 ** (-0.4 * K * X(90 - moon.alt)) * (1 - 10 ** (-0.4 * K * X(90 - alt)));
    return nl * 3.183e-6;
  }

  /* scope: {aperture mm, focal mm, clear (share of light that arrives, 0 to 1), eyepieces: [{mm, afov}]} */
  const views = scope => scope.eyepieces.map(e => {
    const mag = scope.focal / e.mm, exit = scope.aperture / mag;
    return { ...e, mag, exit, field: e.afov / mag, dim: Math.min(1, exit / PUPIL) ** 2 * scope.clear, grab: exit > PUPIL ? (PUPIL / exit) ** 2 : 1 };
  });

  /* Magnitudes above (+) or below (-) the faintest this observer could see. */
  function extended(o, sky, loss, v) {
    const w = o.w, h = o.h || o.w, whole = Math.PI / 4 * w * h * 3600;              // arcsec2
    const m = o.v + loss, sr = rad / 3600, m2 = v.mag ** 2;
    const parts = o.k === 'g' || o.k === 'm' ? [[1, 1], [.5, .16], [.25, .05]] : o.glob ? [[1, 1], [.5, .04], [.25, .012]] : o.even ? [[1, 1]] : [[1, 1], [.5, .25]];  // [share of light, share of area]
    let best = -9;
    if (o.core) parts.push([10 ** (-.4 * (o.core[0] - o.v)), Math.PI / 4 * o.core[1] ** 2 * 3600 / whole]);
    for (const [f, a] of parts) {
      const area = whole * a, sb = m - 2.5 * lg(f) + 2.5 * lg(area);
      best = Math.max(best, 2.5 * lg(lum(sb) / lum(sky) / (FIELD * threshold(lum(sky) * v.dim, area * sr * sr * m2))));
    }
    return best;
  }
  function limit(sky, scope, v) {      // faintest star
    const b = lum(sky), t = threshold(b * v.dim, 1e-9) * 1e-9 * FIELD;             // Ricco's limit: contrast times area
    const lux = t * b * v.dim / (v.dim * (v.grab) * (1)) ;                             // back to the light at the front of the tube
    return -2.5 * lg(lux / v.mag ** 2) - 13.99;
  }
  function margin(o, sky, loss, scope, v) {
    if (o.k === 'c' && !o.glob) {      // open clusters are judged by their stars: the bright ones run about 2.5 mag fainter than the whole
      return (limit(sky, scope, v) - (o.v + 2.5 + loss)) * .8;
    }
    return extended(o, sky, loss, v);
  }

  /* 0 to 10 from magnitudes above the limit */
  const score = m => m <= 0 ? 0 : 10 * (1 - Math.exp(-m / SCALE));
  const SCALE = 2.2;

  const townAt = (zenith, alt) => zenith - .18 * Math.min(airmass(alt) - 1, 3);     // skies brighten toward the horizon

  /* The rating and what made it. at: {alt, sun, moon, sep}; site: {sky} */
  function deep(o, at, site, vs, scope, explain) {
    if (o.v == null || !o.w) return null;
    const loss = K * (airmass(at.alt) - 1);                  // overhead counts as no loss
    const town = lum(townAt(site.sky, at.alt)), extra = moonlight(at.moon, at.alt, at.sep) + twilight(at.sun);
    let best = null;
    for (const v of vs) {
      const m = margin(o, mu(town + extra), loss, scope, v) - fit(o, v);
      if (!best || m > best.m) best = { m, v };
    }
    best.score = score(best.m);
    if (explain) {
      const v = best.v, a = margin(o, DARK, 0, scope, v), b = margin(o, site.sky, 0, scope, v),
        c = margin(o, townAt(site.sky, at.alt), loss, scope, v), d = margin(o, mu(town + extra), loss, scope, v);
      best.parts = [score(a), score(b), score(c), score(d), best.score];
    }
    return best;
  }
  /* Too big for the view, or so small that it looks like a star */
  function fit(o, v) {
    const f = o.w / 60 / v.field, dots = o.w * v.mag;        // share of the view; apparent size in arcminutes
    let p = 0;
    if (f > 1) p += Math.min(1.6, .9 * lg(f) * 2);
    if (dots < 15) p += Math.min(2.5, 2 * lg(15 / dots) + .4);
    return p;
  }

  /* The Moon and planets are bright: what matters is size on the sky and steadier air higher up. */
  const PLANET = { Moon: 9.8, Jupiter: 9.7, Saturn: 9.5, Mars: 0, Venus: 0, Mercury: 0, Uranus: 0, Neptune: 0 };
  function planet(name, arcsec, alt, scope, explain, sun = -18) {
    const base = PLANET[name] || Math.min(name === 'Venus' ? 7.5 : 8.8, 2.2 + 2.35 * Math.log2(Math.max(1, arcsec / 2)) );
    const size = base * Math.min(1, .75 + .25 * scope.aperture / 150);
    const air = Math.min(1, Math.max(.25, .25 + .75 * Math.sin(rad * Math.min(alt, 50)) / Math.sin(rad * 50)));
    const day = name === 'Uranus' || name === 'Neptune' ? Math.min(1, Math.max(0, (-sun - 6) / 6)) : 1;
    const s = size * air * day;
    return { score: s, m: s, parts: explain ? [size, size, size * air, s, s] : undefined };
  }
  return { views, deep, planet, limit, lum, mu, airmass, twilight, moonlight, score, townAt, DARK };
})();
if (typeof module !== 'undefined') module.exports = Rate;
