(async () => {
  const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const json = async f => { const r = await fetch(f); if (!r.ok) throw Error(f); return r.json(); };
  const KIND = { p: 'Planets', m: 'Comets', n: 'Nebulae', g: 'Galaxies', c: 'Clusters' }, FEW = { p: 9, m: 4, n: 6, g: 6, c: 6 }, FLOOR = 2;
  const SKY = [[18, 'City'], [19.3, 'Suburb'], [20.4, 'Edge of town'], [21.2, 'Country'], [21.8, 'Dark site']];
  const WAYS = [['north', 0], ['northeast', 45], ['east', 90], ['southeast', 135], ['south', 180], ['southwest', 225], ['west', 270], ['northwest', 315]];
  const SHORT = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], way = az => Math.round(az / 45) % 8;
  const word = s => s >= 8 ? 'Superb' : s >= 6 ? 'Good' : s >= 4 ? 'Fair' : s >= FLOOR ? 'Faint' : s > .3 ? 'Very faint' : 'Out of reach';

  /* settings: what is saved here, else the page's own starting settings, else a marked example */
  let cfg = Store.get('sky.settings', null), example = false;
  if (!cfg) { try { cfg = await json('mine.json'); } catch { /* none on the public site */ } }
  if (!cfg) {
    example = true; const tz = Intl.DateTimeFormat().resolvedOptions().timeZone, z = await json('data/zones.json').catch(() => ({})), c = z[tz] || ['Greenwich', 51.48, 0];
    cfg = { places: [{ name: c[0], lat: c[1], lon: c[2], tz: z[tz] ? tz : 'Europe/London', sky: 19.3, trees: null }], at: 0, scope: { name: 'NexStar 6SE', aperture: 150, focal: 1500, clear: .7, goto: true, view: 'mirror', eyepieces: [{ mm: 25, afov: 50 }] } };
  }
  const site = () => cfg.places[cfg.at] || cfg.places[0];
  const save = () => { example = false; Store.put('sky.settings', cfg); };

  /* time at the observing place */
  const clock = {}; const hm = d => (clock[site().tz] ??= new Intl.DateTimeFormat('en-US', { timeZone: site().tz, hour: 'numeric', minute: '2-digit' })).format(d);
  const day = (y, m, d, o) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...o }).format(new Date(Date.UTC(y, m - 1, d, 12)));
  const zone = () => { try { return new Intl.DateTimeFormat('en-US', { timeZone: site().tz, timeZoneName: 'longGeneric' }).formatToParts(new Date()).find(p => p.type === 'timeZoneName').value; } catch { return site().tz.replace(/_/g, ' '); } };

  let dso, comets = [], night, all = [], byId = {}, f = .3, live = false, kind = 'all', only = false, open = {}, vs, offset = 0, shown = [], picked = null, views = null, iss = null, passes = [];
  const time = () => new Date(+night.start + f * (night.end - night.start)), idx = () => Math.round(f * night.n);
  const pal = () => { const s = getComputedStyle(document.documentElement), v = k => s.getPropertyValue('--' + k).trim(); return { red: 'red' in document.documentElement.dataset, p: v('p'), n: v('n'), g: v('g'), c: v('c'), m: v('m'), moon: v('moon'), s: v('ink'), ink: v('ink'), soft: v('soft'), pick: v('pick'), star: v('star'), line: v('cline'), line2: v('cname'), grid: v('grid'), rim: v('rim'), milky: v('milky'), trees: v('trees'), halo: v('halo'), moonDark: v('moondark'), panel: v('panel'), font: v('font') }; };
  let P = pal();

  const tonight = () => {                                          // the night going on now, or the next one
    const s = site(), p = Night.parts(new Date(), s.tz); let d = [p.year, p.month, p.day];
    if (p.hour < 12) { const y = new Date(Date.UTC(...[p.year, p.month - 1, p.day - 1])); const n = [y.getUTCFullYear(), y.getUTCMonth() + 1, y.getUTCDate()], e = Night.build(s, ...n); if (Date.now() < e.end) d = n; }
    return d;
  };
  function compute() {
    const t = tonight(), d = new Date(Date.UTC(t[0], t[1] - 1, t[2] + offset)); night = Night.build(site(), d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    vs = Rate.views(cfg.scope); all = [...Night.PLANETS.map(p => Night.planet(p, night, cfg.scope)), ...comets.map(c => Night.comet(c, night, cfg.scope, vs)), ...dso.map(o => Night.fixed(o, night, cfg.scope, vs))];
    byId = Object.fromEntries(all.map(r => [r.o.id, r])); SkyMap.forNight(night);
    passes = iss && Math.abs(night.start - iss.epoch) < Iss.OLD * 864e5 ? Iss.passes(iss, night) : []; byId.ISS = { iss: true, o: { id: 'ISS', n: 'Space station', k: 's' }, spans: [], best: null }; if (picked === 'ISS' && !passes.length) picked = null;
    const now = Date.now(); live = now > night.start && now < night.end;
    if (live) f = night.frac(now); else f = Math.min(.9, night.astro ? night.frac(+night.astro[0] + 18e5) : night.naut ? night.frac(night.naut[0]) : .5);
  }

  /* words */
  const label = o => o.n || o.id, sub = o => o.id === 'Moon' ? Math.round(night.lit * 100) + '% lit' : o.k === 'p' ? `${(o.w * 60).toFixed(o.w * 60 < 10 ? 1 : 0)}″ across, magnitude ${minus(o.v)}` : [o.n && o.k !== 'm' ? o.id : '', o.t, o.k === 'm' ? 'magnitude about ' + minus(Math.round(o.v)) : ''].filter(Boolean).join(' · ');
  const minus = v => String(v).replace('-', '−');
  const span = r => r.spans.map(s => `${s[0] - night.start < 9e5 ? 'dusk' : hm(s[0])} to ${night.end - s[1] < 9e5 ? 'dawn' : hm(s[1])}`).join(', ');
  const upAt = r => { const t = time(); return r.spans.some(s => t >= s[0] && t <= s[1]); };
  const cross = (t, pad = 9e5) => passes.find(p => t > p.track[0].t - pad && t < p.track.at(-1).t + pad);
  const altNow = r => { if (r.iss) { const p = cross(+time(), 0); return p ? Iss.now(p, +time()) : null; } const a = r.alt, i = f * night.n, j = Math.min(night.n - 1, Math.floor(i)), g = i - j; if (!a) return null; let d = r.az[j + 1] - r.az[j]; if (d > 180) d -= 360; if (d < -180) d += 360; return { alt: a[j] * (1 - g) + a[j + 1] * g, az: (r.az[j] + d * g + 360) % 360 }; };
  const vecNow = r => { if (!r.iss) return r.pos ? r.pos[idx()].v : r.v; const q = altNow(r), m = Night.enu(time(), site()), k = Math.PI / 180, c = Math.cos(q.alt * k), e = [c * Math.sin(q.az * k), c * Math.cos(q.az * k), Math.sin(q.alt * k)]; return [0, 1, 2].map(i => m[0][i] * e[0] + m[1][i] * e[1] + m[2][i] * e[2]); };
  function status(r) {
    if (!r.spans.length) return ['Not up', 'tonight'];
    const p = altNow(r); if (upAt(r)) return [Math.round(p.alt) + '°', 'high, ' + SHORT[way(p.az)]];
    const next = r.spans.find(s => s[0] > time()); return next ? [hm(next[0]), p.alt > Night.floor(site(), p.az) ? 'once it’s dark' : 'comes up'] : ['Gone', 'after ' + hm(r.spans.at(-1)[1])];
  }

  /* one row: rating, name, where it is now, and a bar on the same scale as the slider. Brighter bar, better view. */
  function bar(r) {
    const N = night.n, top = r.best.score || 1;
    return r.spans.map(s => {
      const st = [], step = Math.max(1, Math.ceil((s[3] - s[2]) / 16));
      for (let i = s[2]; i <= s[3]; i += step) st.push(`color-mix(in srgb,var(--k) ${Math.round(18 + 82 * (r.rate[i] / top) ** 1.6)}%,var(--panel)) ${((i - s[2]) / Math.max(1, s[3] - s[2]) * 100).toFixed(0)}%`);
      if (st.length === 1) st.push(st[0]);
      return `<i style="left:${night.frac(s[0]) * 100}%;width:${(s[1] - s[0]) / (night.end - night.start) * 100}%;background:linear-gradient(90deg,${st})"></i>`;
    }).join('') + `<u style="left:${r.best.i / N * 100}%"></u>`;
  }
  function row(r) {
    const o = r.o, m = Store.marks[o.id] || {}, b = r.best, s = b && o.v != null && b.q ? b.score : null;
    return `<li class="row" data-id="${esc(o.id)}" data-k="${o.k}"><button><span class="top"><span class="tile${s == null ? ' none' : ''}">${s == null ? '–' : s.toFixed(s >= 9.95 || s < .05 ? 0 : 1)}</span><span class="nm"><b>${esc(label(o))}</b><span>${esc(sub(o))}${m.seen ? ' · seen' : ''}${m.want ? ' · on my list' : ''}</span></span><span class="at"></span></span>${b ? `<span class="bar" style="display:block">${bar(r)}</span><span class="hrs">${span(r)}, best at <b>${hm(night.t(b.i))}</b></span>` : ''}</button></li>`;
  }

  const lamp = m => m < -3.8 ? 'as bright as Venus' : m < -2 ? 'as bright as Jupiter' : m < -.5 ? 'brighter than any star' : 'as bright as a bright star';
  const passSpan = p => { const a = hm(new Date(p.t0)), b = hm(new Date(p.t1)); return (a.slice(-3) === b.slice(-3) ? a.slice(0, -3) : a) + ' to ' + b; };
  const heading = p => { const a = SHORT[way(p.a.az)], b = SHORT[way(p.b.az)]; return a === b ? 'in the ' + a : `${a} to ${b}`; };
  const passRow = p => `<span class="top"><span class="tile ico"><svg viewBox="-9 -9 18 18" aria-hidden="true"><g transform="rotate(-28)"><path d="M-8-1H8V1H-8zM-2-3H2V3H-2zM-8-5h3.6V5H-8zM4.4-5H8V5H4.4z"/></g></svg></span><span class="nm"><b>${passSpan(p)}</b><span>${heading(p)}, ${lamp(p.mag)}</span></span><span class="at"><b>${Math.round(p.top.alt)}°</b>at its highest</span></span>`;
  function showPass(p) { picked = 'ISS'; follow = false; live = false; f = night.frac(p.top.t); tick(); scrollTo(0, 0); }

  function pool() {                                                // what the list and the map both show
    const q = $('find').value.trim().toLowerCase().replace(/^messier\s*/, 'm').replace(/^m\s+/, 'm').replace(/^(ngc|ic)\s*(?=\d)/, '$1 ');
    if (q) {
      const hit = r => { const o = r.o, id = o.id.toLowerCase(), x = (o.x || '').toLowerCase(), n = (o.n || '').toLowerCase(); return id === q || x === q ? 0 : n.startsWith(q) || id.startsWith(q) || x.startsWith(q) ? 1 : n.includes(q) || (/^\d+$/.test(q) && id.endsWith(' ' + q)) ? 2 : 9; };
      return all.map(r => [hit(r), r]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0] || (b[1].best?.score || 0) - (a[1].best?.score || 0)).slice(0, 30).map(x => x[1]);
    }
    return all.filter(r => (kind === 'mine' ? Store.marks[r.o.id]?.want || Store.marks[r.o.id]?.seen : kind === 'all' || r.o.k === kind) && (kind === 'mine' || r.best && r.best.score >= FLOOR) && (!only || upAt(r)));
  }
  const byBest = (a, b) => (b.best?.score ?? -1) - (a.best?.score ?? -1);
  function list() {
    const items = pool(), q = $('find').value.trim(), out = []; shown = items;
    const group = (key, title, k, rs, few) => { const n = open[key] ? 400 : few, rest = rs.length - n; out.push(`<h2 ${k ? `data-k="${k}"` : ''}>${k ? '<span class="dot"></span>' : ''}${title}<small>${rs.length} ${k ? 'out' : rs.length === 1 ? 'object' : 'objects'}</small></h2><ul>${rs.slice(0, n).map(row).join('')}</ul>${rest > 0 ? `<button class="more" data-more="${key}">Show ${rest} more</button>` : ''}`); };
    if (passes.length && (q ? /^(iss|space|station|inter)/.test(q.toLowerCase()) : kind === 'all' || kind === 'p')) out.push(`<h2 data-k="s"><span class="dot"></span>Space station<small>${passes.length === 1 ? 'crosses once' : passes.length === 2 ? 'crosses twice' : `crosses ${passes.length} times`}</small></h2><ul>${passes.map((p, i) => `<li class="pass" data-k="s"><button data-pass="${i}">${passRow(p)}</button></li>`).join('')}</ul>`);
    if (q || kind === 'mine') { if (items.length || !(out.length)) out.push(items.length ? `<ul>${(q ? items : items.sort(byBest)).map(row).join('')}</ul>` : `<p class="empty">${q ? 'Nothing here goes by that name. Try a number, like M57 or NGC 7331.' : 'Your list is empty. Open an object and press “Add to my list”.'}</p>`); }
    else if ($('sort').value === 'time') {
      const hours = {}; for (const r of items) { const h = Math.floor((night.t(r.best.i) - night.start) / 36e5 + Night.parts(night.start, site().tz).minute / 60); (hours[h] ??= []).push(r); }
      for (const h of Object.keys(hours).sort((a, b) => a - b)) { const a = new Date(+night.start - Night.parts(night.start, site().tz).minute * 6e4 + h * 36e5); group('h' + h, `Best around ${hm(a).replace(':00', '')}`, '', hours[h].sort(byBest), 8); }
    } else for (const k of 'pmngc') {
      if (kind !== 'all' && kind !== k) continue; const rs = items.filter(r => r.o.k === k).sort(byBest); if (rs.length) group(k, KIND[k], k, rs, kind === 'all' ? FEW[k] : 40);
      else if (kind === k || !'pm'.includes(k)) out.push(`<h2 data-k="${k}"><span class="dot"></span>${KIND[k]}</h2><p class="empty">${night.polar === 'day' ? 'The sky stays too bright tonight.' : `None rates ${FLOOR} or more${only ? ' at this time' : ' tonight'}.`}</p>`);
    }
    if (!q && kind !== 'mine') { const n = all.filter(r => (kind === 'all' || r.o.k === kind) && r.best && r.best.score < FLOOR).length; if (n) out.push(`<p class="empty">${n} more are up but rate under ${FLOOR} from ${esc(site().name)} with this telescope. Search finds them all the same.</p>`); }
    $('rows').innerHTML = out.join('') + `<footer class="soft">Ratings run from 0 to 10 for the ${esc(cfg.scope.name)}. Open an object to see what raised or lowered its rating.</footer>`; tick();
  }

  /* everything that follows the slider */
  function tick() {
    const t = time(), i = idx(), rows = $('rows'); $('time').textContent = hm(t); $('only').textContent = 'Up at ' + hm(t); $('slide').value = f * 1000; $('slide').setAttribute('aria-valuetext', hm(t)); $('now').hidden = !(Date.now() > night.start && Date.now() < night.end) || live;
    if (offset) { $('now').hidden = false; $('now').textContent = 'Tonight'; } else $('now').textContent = 'Now';
    rows.style.setProperty('--t', f); $('align').hidden = !cfg.scope.goto; if (cfg.scope.goto) $('align').innerHTML = align(t, i);
    for (const li of rows.querySelectorAll('.row')) { const r = byId[li.dataset.id], s = status(r); li.classList.toggle('down', !upAt(r)); li.querySelector('.at').innerHTML = `<b>${esc(s[0])}</b>${esc(s[1])}`; }
    map(t, i);
  }
  function align(t, i) {                                           // three bright, well spread things for the mount's alignment
    if (night.sun[i] > -4) return 'Wait for dusk to align the telescope.';
    const m = Night.enu(t, site()), s = site(), c = [...starList.filter(q => q.n && q.mag < 1.4), ...['Venus', 'Mars', 'Jupiter', 'Saturn'].map(p => ({ n: p, v: byId[p].pos[i].v }))].map(q => ({ ...q, ...Night.altaz(m, q.v) })).filter(q => q.alt > 20 && q.alt < 75 && q.alt > Night.floor(s, q.az) + 3);
    let best = null; const sep = (a, b) => Math.acos(Math.min(1, Night.dot(a.v, b.v))) * 57.3;
    for (let a = 0; a < c.length; a++) for (let b = a + 1; b < c.length; b++) for (let d = b + 1; d < c.length; d++) { const q = Math.min(sep(c[a], c[b]), sep(c[a], c[d]), sep(c[b], c[d])); if (!best || q > best[0]) best = [q, c[a], c[b], c[d]]; }
    return best && best[0] > 25 ? `Align on ${best.slice(1).map((q, j) => `<button data-star="${esc(q.n)}" aria-pressed="${picked === q.n || picked === 'star:' + q.n}">${esc(q.n)} <span>${SHORT[way(q.az)]}</span></button>`).join(' ')}` : `Fewer than three bright stars are well placed at ${hm(t)}.`;
  }
  /* the object picked on the map: its name and two buttons above the map */
  let follow = false; const CLOSE = 4;
  function chosen(r, p) {
    $('pick').classList.toggle('on', !!r); $('pick').inert = !r; if (!r) return; const s = r.best && r.o.v != null && r.best.q ? r.best.score.toFixed(1) + ' tonight' : '';
    $('pick').dataset.k = r.o.k; $('pick').dataset.id = r.o.id; $('pk-n').textContent = label(r.o); const next = r.iss && !p && (cross(+time()) || passes.find(x => x.t0 > time()) || passes.at(-1)); $('pk-s').textContent = next ? `crosses at ${hm(new Date(next.top.t))}` : [s, r.iss && p && !p.lit ? 'in shadow' : '', p && p.alt > 0 ? `${Math.round(p.alt)}° high, ${SHORT[way(p.az)]}` : 'not up now'].filter(Boolean).join(' · ');
    $('pk-more').hidden = !!r.star; $('pk-zoom').textContent = follow ? 'Zoom out' : 'Zoom in'; $('pk-zoom').disabled = !(p && p.alt > 0);
  }
  function star(id) {                                              // a bright star, picked from the alignment line
    const n = id.slice(5), q = starList.find(x => x.n === n); if (!q) return null; const h = night.mats.map(m => Night.altaz(m, q.v));
    return byId[id] = { star: true, o: { id, n, k: 's' }, v: q.v, alt: h.map(x => x.alt), az: h.map(x => x.az), spans: [], best: null };
  }
  function choose(id) { if (id !== picked) { const was = follow; follow = false; picked = id; map(); if (was) zoomTo(); } }
  const ms = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 450;
  function wholeSky() { follow = false; if (ms()) SkyMap.glide(null, 180, 1, ms()).then(() => map()); else { SkyMap.reset(); SkyMap.face(180); } map(); }
  function zoomTo() {
    const r = byId[picked], p = r && altNow(r); if (!p || p.alt <= 0) return; const v = vecNow(r), z = Math.max(CLOSE, SkyMap.zoom); follow = true;
    if (ms()) { SkyMap.glide(v, p.az, z, ms()).then(() => map()); chosen(r, p); } else { SkyMap.glide(v, p.az, z, 0); map(); }
  }
  function map(t = time(), i = idx()) {
    if (picked && !byId[picked] && picked.startsWith('star:')) star(picked);
    const extra = picked && byId[picked] && !byId[picked].iss && !shown.includes(byId[picked]) ? [byId[picked]] : [];
    const mine = {}, cap = kind === 'all' && !$('find').value ? { p: 9, m: 4, n: 14, g: 12, c: 12 } : { p: 9, m: 20, n: 40, g: 40, c: 40 }, fame = r => (r.best?.score || 0) + (r.o.n ? 1.5 : 0) + (/^M\d/.test(r.o.id) ? 1 : 0);
    const objects = [...shown, ...extra].filter(r => r.spans.length ? upAt(r) || r.o.id === picked : r.o.id === picked).map(r => ({ id: r.o.id, k: r.o.k, v: r.pos ? r.pos[i].v : r.v, score: r.best?.score || 0, fame: fame(r), label: r.o.id === 'Moon' ? 'Moon' : r.o.n && r.o.n.length < 20 ? r.o.n : r.o.id, phase: night.phase })).sort((a, b) => b.fame - a.fame).filter(o => o.id === picked || (mine[o.k] = (mine[o.k] || 0) + 1) <= cap[o.k] * SkyMap.zoom ** 2).sort((a, b) => (b.k === 'p') - (a.k === 'p') || b.fame - a.fame);
    const r = picked && byId[picked], p = r && (r.iss || r.alt) && altNow(r), near = cross(+t); if (follow && !(p && p.alt > 0)) follow = false;
    if (follow) { SkyMap.at(t, site()); SkyMap.glide(vecNow(r), p.az, SkyMap.zoom, 0); }
    chosen(r, p); faced(); SkyMap.draw({ sat: near && { track: near.track, now: Iss.now(near, +t), at: hm(new Date(near.top.t)) }, time: t, sun: night.sun[i], objects, picked, pal: P, site: site(), path: r && r.alt ? r.alt.map((alt, j) => ({ alt, az: r.az[j] })) : null });
  }

  function frame() {                                               // everything that changes with the night, the place or the telescope
    const s = site(), [y, m, d] = night.date; if (tab === 'sky') $('title').textContent = offset ? day(y, m, d, { weekday: 'short', month: 'short', day: 'numeric' }) : 'Tonight, ' + day(y, m, d, { month: 'short', day: 'numeric' });
    $('where').innerHTML = cfg.places.map((p, i) => `<option value="${i}" ${i === cfg.at ? 'selected' : ''}>${esc(p.name)}${i === cfg.at ? ', ' + esc(zone()) : ''}</option>`).join('') + '<option value="add">Add or change a place…</option>';
    const lit = Math.round(night.lit * 100), { moonrise: up, moonset: down } = night, was = night.moon[0].alt > 0;
    const moon = up && down ? (up < down ? `up from ${hm(up)} to ${hm(down)}` : `down from ${hm(down)} to ${hm(up)}`) : up ? `rises at ${hm(up)}` : down ? `sets at ${hm(down)}` : was ? 'up all night' : 'down all night';
    $('sum').innerHTML = (example ? `<span class="warn">${esc(site().name)} is only an example. Set your own place in Settings.</span><br>` : '') + (night.astro ? `Fully dark from <b>${hm(night.astro[0])}</b> to <b>${hm(night.astro[1])}</b>. ` : night.naut ? `Never fully dark, darkest around ${hm(new Date((+night.naut[0] + +night.naut[1]) / 2))}. ` : 'No real darkness tonight. ') + `Moon ${lit}% lit, <b>${moon}</b>.<span id="wx"></span>`; weather();
    const st = []; for (let i = 0; i <= 40; i++) { const a = night.sun[Math.round(i / 40 * night.n)]; st.push(`${P.red ? `rgb(${Math.round(20 + 110 * Math.max(0, Math.min(1, (a + 18) / 18)))},0,0)` : mixSky(a)} ${i * 2.5}%`); } $('shade').style.background = `linear-gradient(90deg,${st})`;
    const a = up ? (was && down && down < up ? 0 : night.frac(up)) : was ? 0 : 1, b = down && (!up || down > up) ? night.frac(down) : up || was ? 1 : 1; $('moonup').style.cssText = a < b ? `left:${a * 100}%;width:${(b - a) * 100}%` : 'display:none';
    const p = Night.parts(night.start, s.tz), first = +night.start - (p.minute * 60 + p.second) * 1000 + 36e5, h = []; for (let t = first; t < night.end; t += 36e5) { const x = night.frac(t); if (x > .03 && x < .97 && (Night.parts(new Date(t), s.tz).hour % (night.end - night.start > 9 * 36e5 ? 3 : 2)) === 0) h.push(`<span style="left:${x * 100}%">${hm(new Date(t)).replace(':00', '')}</span>`); } $('hours').innerHTML = h.join(''); $('passes').innerHTML = passes.map(p => `<i style="left:${night.frac(p.top.t) * 100}%"></i>`).join('');
    $('kinds').innerHTML = [['all', 'All'], ...Object.entries(KIND), ['mine', 'My list']].map(([k, n], i) => (i === 1 ? `<button id="only" aria-pressed="${only}"></button>` : '') + `<button data-kind="${k}" data-k="${k}" aria-pressed="${k === kind}">${KIND[k] ? '<span class="dot"></span>' : ''}${n}</button>`).join('');
    list(); if (tab === 'week') week(); if (tab === 'events') events();
  }
  /* The forecast, from Open-Meteo, or from MET Norway when that one does not answer. The place is rounded to a tenth of a degree before it is sent. */
  const skies = {}, asking = {}, failed = {}, BY = { om: '<a href="https://open-meteo.com/" target="_blank" rel="noopener">Weather data by Open-Meteo.com</a>', no: '<a href="https://www.met.no/en" target="_blank" rel="noopener">Weather data by MET Norway</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>)' };
  const get = async u => { const r = await fetch(u, { signal: AbortSignal.timeout?.(12000) }); if (!r.ok) throw Error(r.status); return r.json(); };
  async function openMeteo(la, lo) {
    const u = v => `https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&hourly=${v}&timeformat=unixtime&forecast_days=16`;
    const h = (await get(u('cloud_cover,temperature_2m,relative_humidity_2m,wind_gusts_10m,wind_speed_250hPa')).catch(e => { if (e.message !== '400') throw e; return get(u('cloud_cover')); })).hourly;
    return { by: 'om', t: h.time.map(x => x * 1000), c: h.cloud_cover, T: h.temperature_2m, h: h.relative_humidity_2m, g: h.wind_gusts_10m, j: h.wind_speed_250hPa };
  }
  async function metNorway(la, lo) {
    const s = (await get(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${la}&lon=${lo}`)).properties.timeseries, d = k => s.map(x => x.data.instant.details[k] ?? null);
    return { by: 'no', t: s.map(x => Date.parse(x.time)), c: d('cloud_area_fraction'), T: d('air_temperature'), h: d('relative_humidity'), g: d('wind_speed').map(x => x == null ? null : x * 3.6 * 1.4) };      // steady wind only, so gusts are a guess
  }
  const noSky = () => example || location.hostname.endsWith('claude.ai') || location.hostname.endsWith('claudeusercontent.com');
  async function forecast() {                                      // one question an hour for each place; the last answer is kept for places with no signal
    if (noSky()) return null; const s = site(), la = s.lat.toFixed(1), lo = s.lon.toFixed(1), key = la + ',' + lo, now = Date.now();
    if (!skies[key]) { const k = Store.get('sky.forecast', null); if (k?.key === key && now - k.at < 1728e5) skies[key] = k; }
    if (skies[key] && now - skies[key].at < 36e5) return skies[key];
    if (now - failed[key] < 6e4) return skies[key] || null;
    return asking[key] ??= openMeteo(la, lo).catch(() => metNorway(la, lo)).then(w => { w.key = key; w.at = Date.now(); Store.put('sky.forecast', w); return skies[key] = w; }, () => { failed[key] = Date.now(); return skies[key] || null; }).finally(() => delete asking[key]);
  }
  const near = t => hm(new Date(Math.round(t / 18e5) * 18e5)).replace(':00', '');
  const range = (a, b) => { const x = near(a), y = near(b); return (x.slice(-3) === y.slice(-3) ? x.slice(0, -3) : x) + ' to ' + y; };
  const cover = l => l.clear && l.clear[1] - l.clear[0] >= l.b - l.a - 18e5 ? 'Clear all night' : l.clear && l.clear[1] - l.clear[0] >= 36e5 ? `Clear about ${range(...l.clear)}` : l.cloud > 75 ? 'Cloudy all night' : `Mostly cloudy, about ${Math.round(l.cloud / 10) * 10}% covered`;
  const veil = (n, w) => { const st = []; for (let i = 0; i <= 24; i++) { const c = Week.at(w, 'c', +n.start + (n.end - n.start) * i / 24); st.push(`color-mix(in srgb,var(--ink) ${c == null ? 0 : Math.round(c * .85)}%,transparent) ${(i / 24 * 100).toFixed(1)}%`); } return `linear-gradient(90deg,${st})`; };
  const kept = w => Date.now() - w.at > 72e5 ? ` Forecast kept from ${Math.round((Date.now() - w.at) / 36e5)} hours ago.` : '';
  async function weather() {
    const n = night, away = (n.end - Date.now()) / 864e5; $('clouds').style.background = 'none'; if (noSky() || away < 0 || away > 15) return;
    const w = await forecast(); if (n !== night || !$('wx')) return; if (!w) { $('wx').textContent = navigator.onLine ? ' The cloud forecast did not load.' : ''; return; }
    $('clouds').style.background = veil(n, w); const l = Week.look(n, w); if (l.known) $('wx').innerHTML = ` <b>${cover(l)}.</b>${kept(w)} ${BY[w.by]}`;
  }

  /* ---------- the nights ahead ---------- */
  const NIGHTS = 10; let tab = 'sky', ahead = null;
  const us = () => /-(US|LR)\b/i.test(navigator.language) || /^(America\/(New_York|Detroit|Chicago|Denver|Boise|Phoenix|Los_Angeles|Anchorage|Kentucky|Indiana|Juneau|North_Dakota)|Pacific\/Honolulu)/.test(site().tz);
  const deg = c => us() ? Math.round(c * 1.8 + 32) + '°F' : minus(Math.round(c)) + '°C', speed = k => us() ? Math.round(k / 1.609) + ' mph' : Math.round(k) + ' km/h';
  function moonTimes(n) { const { moonrise: up, moonset: down } = n; return up && down ? (up < down ? `up ${hm(up)} to ${hm(down)}` : `down ${hm(down)} to ${hm(up)}`) : up ? `rises at ${hm(up)}` : down ? `sets at ${hm(down)}` : n.moon[0].alt > 0 ? 'up all night' : 'down all night'; }
  const dayName = (n, i) => i ? day(...n.date, { weekday: 'short', month: 'short', day: 'numeric' }) : 'Tonight';
  const shadeOf = n => { const st = []; for (let i = 0; i <= 40; i++) { const a = n.sun[Math.round(i / 40 * n.n)]; st.push(`${P.red ? `rgb(${Math.round(20 + 110 * Math.max(0, Math.min(1, (a + 18) / 18)))},0,0)` : mixSky(a)} ${i * 2.5}%`); } return `linear-gradient(90deg,${st})`; };
  const moonBar = n => { const { moonrise: up, moonset: down } = n, was = n.moon[0].alt > 0, A = up ? n.frac(up) : null, B = down ? n.frac(down) : null, out = A == null && B == null ? (was ? [[0, 1]] : []) : A == null ? [[0, B]] : B == null ? [[A, 1]] : A < B ? [[A, B]] : [[0, B], [A, 1]]; return out.filter(x => x[1] > x[0]); };
  const hourMarks = n => { const s = site(), p = Night.parts(n.start, s.tz), first = +n.start - (p.minute * 60 + p.second) * 1000 + 36e5, h = []; for (let t = first; t < n.end; t += 36e5) { const x = n.frac(t); if (x > .03 && x < .97 && Night.parts(new Date(t), s.tz).hour % (n.end - n.start > 9 * 36e5 ? 3 : 2) === 0) h.push([x, hm(new Date(t)).replace(':00', '')]); } return h; };
  function nights() {
    const s = site(), t = tonight(), key = JSON.stringify([s, t]); if (ahead?.key !== key) ahead = { key, n: [...Array(NIGHTS)].map((_, i) => { const d = new Date(Date.UTC(t[0], t[1] - 1, t[2] + i)); return Night.build(s, d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); }) }; return ahead.n;
  }
  async function week() {
    const ns = nights(), key = ahead.key; drawWeek(ns, skies[site().lat.toFixed(1) + ',' + site().lon.toFixed(1)], !noSky()); const w = await forecast(); if (tab === 'week' && ahead.key === key) drawWeek(ns, w, false);
  }
  function drawWeek(ns, w, waiting) {
    const L = ns.map((n, i) => Week.look(n, w, i ? 0 : Date.now())), rated = L.map((l, i) => ({ l, i })).filter(x => x.l.score != null), top = [...rated].sort((a, b) => b.l.score - a.l.score || a.i - b.i), good = top.filter(x => x.l.score >= 5).slice(0, 3).sort((a, b) => a.i - b.i), name = i => i ? day(...ns[i].date, { weekday: 'long' }) + (i > 6 ? ', ' + day(...ns[i].date, { month: 'short', day: 'numeric' }) : '') : 'tonight', and = a => a.length < 3 ? a.join(' and ') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1), cap = t => t[0].toUpperCase() + t.slice(1);
    const nm = Astronomy.SearchMoonPhase(0, new Date(+ns[0].start - 864e5), 40)?.date, nd = nm && Night.parts(nm, site().tz), dark = nd ? `The Moon is new on ${day(nd.year, nd.month, nd.day, { month: 'long', day: 'numeric' })}, so skies are darkest around then.` : '';
    let head, more; const best = top[0];
    if (!rated.length) { head = waiting ? 'Checking the forecast…' : 'Moon only for now'; more = waiting ? '' : example ? 'Set your own place in Settings to see the weather.' : noSky() ? 'This copy of the page can’t load the weather.' : navigator.onLine ? 'The weather forecast did not load. Try again in a while.' : 'You are offline, so there is no weather.'; }
    else if (good.length) { head = `Best: ${and(good.map(x => name(x.i)))}`; const b = [...good].sort((x, y) => y.l.score - x.l.score)[0]; more = b.l.window ? `${cap(name(b.i))} looks best of all, about ${range(...b.l.window)}.` : ''; }
    else { head = `No good night in the next ${rated.length}`; more = best.l.score >= 1.5 ? `The best chance is ${name(best.i)}${best.l.window ? `, about ${range(...best.l.window)}` : ''}.` : 'Clouds cover them all.'; }
    $('w-sum').innerHTML = `<h2>${head}</h2><p>${[more, dark].filter(Boolean).join(' ')}</p>`;
    $('w-hours').innerHTML = hourMarks(ns[0]).map(([x, t]) => `<span style="left:${x * 100}%">${t}</span>`).join('');
    $('w-rows').innerHTML = ns.map((n, i) => {
      const l = L[i], s = l.score, lit = Math.round(n.lit * 100), a = l.window, over = l.pts.length < 2;
      const say = over ? 'Nearly over' : l.known ? cover(l) : w ? 'No forecast this far ahead' : 'Weather not known', bits = [];
      if (a && !(l.clear && a[0] === l.clear[0] && a[1] === l.clear[1])) bits.push(`best <b>${range(...a)}</b>`);
      if (l.score >= 4 && l.dark < .68) bits.push('bright Moon, so planets are the pick');
      if (l.low != null && l.known) bits.push(`low ${deg(l.low)}`); if (l.gust > 24) bits.push(`gusts to ${speed(l.gust)}`); if (l.dew && l.known) bits.push(l.low < 0 ? 'frost likely' : 'dew likely');
      if (l.known && l.cloud < 70 && l.jet != null) { if (l.jet > 150) bits.push('planets may shimmer'); else if (l.jet < 80) bits.push('steady air for planets'); }
      return `<li class="night" ${s == null ? '' : `style="--q:${Math.round(18 + 82 * Math.min(1, s / 8))}%"`}><button data-night="${i}"><span class="top"><span class="tile${s == null ? ' none' : s < 4 ? ' low' : ''}">${s == null ? '–' : s.toFixed(s >= 9.95 || s < .05 ? 0 : 1)}</span><span class="nm"><b>${dayName(n, i)}${i > 5 && l.known ? ' <em>less certain</em>' : ''}</b><span>${say}</span></span><span class="at mo"><canvas data-moon="${i}" width="66" height="66"></canvas><span><b>${lit}%</b>Moon</span></span></span><span class="nbar" style="background:${shadeOf(n)}">${w ? `<i class="cl" style="background:${veil(n, w)}"></i>` : ''}${hourMarks(n).map(([x]) => `<i class="tk" style="left:${x * 100}%"></i>`).join('')}${moonBar(n).map(([p, q]) => `<i class="mn" style="left:${p * 100}%;width:${(q - p) * 100}%;opacity:${(.3 + .7 * n.lit).toFixed(2)}"></i>`).join('')}</span><span class="hrs">Moon ${moonTimes(n)}${bits.length ? '<br>' + cap(bits.join(', ').replace(/^<b>/, '')) : ''}</span></button></li>`;
    }).join('');
    for (const c of $('w-rows').querySelectorAll('canvas')) { const x = c.getContext('2d'); x.translate(33, 33); SkyMap.moon(x, 30, ns[+c.dataset.moon].phase, P); }
    $('w-foot').innerHTML = `Each night gets 0 to 10 for faint galaxies and nebulae: clear sky first, then how much the Moon lights it up from ${esc(site().name)}, then wind. The Moon and planets stay good on any clear night. White on the bar is cloud, and the line under it is the Moon. Press a night to see what is out.${w ? kept(w) + ' ' + BY[w.by] : ''}`;
  }
  function go(to) {
    tab = to; document.body.dataset.tab = to; for (const b of $('tabs').children) b.setAttribute('aria-pressed', b.dataset.tab === to); $('week').hidden = to !== 'week'; $('events').hidden = to !== 'events'; $('main').hidden = $('head').hidden = to !== 'sky'; scrollTo(0, 0);
    if (to === 'week') { $('title').textContent = 'Nights ahead'; week(); } else if (to === 'events') { $('title').textContent = 'Special events'; events(); } else { frame(); SkyMap.resize(); map(); }
  }
  $('tabs').onclick = e => { const b = e.target.closest('button'); if (b && b.dataset.tab !== tab) go(b.dataset.tab); };
  $('w-rows').onclick = e => { const b = e.target.closest('[data-night]'); if (!b) return; const i = +b.dataset.night, w = skies[site().lat.toFixed(1) + ',' + site().lon.toFixed(1)]; offset = i; compute(); const a = Week.look(night, w, i ? 0 : Date.now()).window; if (a && !live) f = night.frac((a[0] + a[1]) / 2); go('sky'); };

  /* ---------- special events ---------- */
  let type = 'all', fest = null; const TYPES = { iss: 'Space station', meteors: 'Meteors', pair: 'Pairings', jupiter: 'Jupiter', eclipse: 'Eclipses', planet: 'Planets' }, TINT = { iss: 's', meteors: 'm', pair: 'g', jupiter: 'p', eclipse: 'n', planet: 'c' };
  async function events() {
    const s = site(), t = tonight(), key = JSON.stringify([s, t, iss && iss.epoch]); if (fest?.key === key) return drawEvents(); const mine = fest = { key, list: [], busy: true }; drawEvents();
    const memo = {}, get = d => memo[d] ??= Night.build(s, ...d), from = Date.now(), rest = () => new Promise(r => setTimeout(r)), out = mine.list, more = async x => { out.push(...x); await rest(); if (fest === mine && tab === 'events') drawEvents(); return fest === mine; };
    await rest(); const ns = []; for (let i = 0; i < 30; i++) { ns.push(get(Events.shift(t, i))); if (i % 5 === 4) await rest(); }
    if (iss) for (let i = 0; i < 10; i++) { const n = ns[i]; if (Math.abs(n.start - iss.epoch) < Iss.OLD * 864e5) out.push(...Iss.passes(iss, n).filter(p => p.t1 > from).map(p => ({ type: 'iss', ...p, t: p.top.t, date: n.date, id: 'ISS' }))); }
    if (!await more(Events.jupiter(ns.slice(0, 14), from)) || !await more(Events.pairs(s, from, get, ns)) || !await more(Events.eclipses(s, from, get)) || !await more(Events.planets(s, from))) return;
    await more(Events.showers(s, from, get).filter(e => e.rate >= 10)); mine.busy = false; if (tab === 'events' && fest === mine) drawEvents();
  }
  const between = (a, b) => { const x = hm(new Date(a)), y = hm(new Date(b)); return (x.slice(-3) === y.slice(-3) ? x.slice(0, -3) : x) + ' to ' + y; }, some = n => n < 10 ? Math.max(1, Math.round(n)) : Math.round(n / 5) * 5, The = x => x === 'Moon' ? 'the Moon' : x;
  function tell(e) {                                               // title, time, and what there is to see
    const at = hm(new Date(e.t)), wide = [...vs].sort((a, b) => b.field - a.field)[0];
    if (e.type === 'iss') return ['Space station', `${passSpan(e)}, ${heading(e)}`, `${Math.round(e.top.alt)}° at its highest, ${lamp(e.mag)}.${e.fades ? ' It fades out as it enters Earth’s shadow.' : e.begins ? ' It appears out of Earth’s shadow.' : ''}`];
    if (e.type === 'meteors') return [`${e.name.slice(0, -1)} meteors`, `Best around ${near(e.t)}`, `About ${some(e.here)} an hour from ${esc(site().name)}, or ${some(e.far)} from a dark place.${e.moon && e.lit > .4 ? ' Moonlight hides the faint ones.' : ''}`];
    if (e.type === 'jupiter') { const when = !e.whole0 && e.whole1 ? `Until ${hm(new Date(e.t1))}` : e.whole0 && !e.whole1 ? `From ${hm(new Date(e.t0))}` : between(e.t0, e.t1); return e.two ? [`Two moon shadows on Jupiter`, `Together ${between(...e.both)}`, `${e.name} and ${e.two} each cast a small black dot on the clouds.`] : [`${e.name}’s shadow on Jupiter`, when, 'A small black dot crosses the clouds. Use your highest power.']; }
    if (e.type === 'pair') { const d = e.sep < 1 ? `${Math.round(e.sep * 60)}′` : e.sep.toFixed(1) + '°', two = e.a === 'Moon' ? `The Moon and ${e.b}` : `${e.a} and ${e.b}`; return e.covers ? [`The Moon covers ${e.b}`, `Around ${at}`, `${Math.round(e.lit * 100)}% lit Moon. Start watching half an hour early.`] : [two, `Closest at ${at}, ${d} apart`, e.sep < wide.field * .85 ? `Both fit in one view with the ${wide.mm} mm eyepiece.` : 'Too far apart for one telescope view. Good by eye or in binoculars.']; }
    if (e.type === 'eclipse' && e.of === 'Sun') return [`${e.kind === 'total' ? 'Total' : e.kind === 'annular' ? 'Ring' : 'Partial'} eclipse of the Sun`, `${between(e.t0, e.t1)}, deepest at ${at}`, `${Math.max(1, Math.round(e.cover * 100))}% covered. Never look at the Sun without a solar filter over the front of the telescope.`];
    if (e.type === 'eclipse') return [`${e.kind === 'total' ? 'Total' : e.kind === 'partial' ? 'Partial' : 'Faint'} eclipse of the Moon`, `${between(e.t0, e.t1)}, deepest at ${at}`, e.kind === 'penumbral' ? 'Only a light shading on one side.' : e.kind === 'total' ? 'The whole Moon turns red.' : `${Math.max(1, Math.round(e.cover * 100))}% in the dark shadow.`];
    return e.what === 'opposition' ? [`${e.name} at its best`, 'Up all night, for weeks around this date', `${e.size.toFixed(e.size < 10 ? 1 : 0)}″ across, its largest of the year.`] : [`${e.name} farthest from the Sun`, e.side === 'evening' ? 'Look west after sunset' : 'Look east before sunrise', `The easiest time to catch it in the ${e.side} sky.`];
  }
  function drawEvents() {
    const t = tonight(), now = Night.parts(new Date(), site().tz), today = Date.UTC(now.year, now.month - 1, now.day), days = d => Math.round((Date.UTC(d[0], d[1] - 1, d[2]) - Date.UTC(t[0], t[1] - 1, t[2])) / 864e5), all = fest.list.filter(e => !(e.type === 'jupiter' && e.two && fest.list.some(x => x !== e && x.type === 'jupiter' && x.name === e.two && String(x.date) === String(e.date) && x.two === e.name && (x.t0 < e.t0 || (x.t0 === e.t0 && x.name < e.name))))).sort((a, b) => a.t - b.t), old = iss ? Iss.age(iss) : 99;
    $('e-kinds').innerHTML = [['all', 'All'], ...Object.entries(TYPES)].map(([k, n]) => `<button data-type="${k}" data-k="${TINT[k] || ''}" aria-pressed="${k === type}">${k === 'all' ? '' : '<span class="dot"></span>'}${n}</button>`).join('');
    const say = type !== 'all' && type !== 'iss' ? '' : old > Iss.OLD ? `The space station is off the map: ${iss ? `its orbit here is ${Math.round(old)} days old, too old to trust` : 'its orbit did not load'}. Open the page with a connection to refresh it.` : old > Iss.LOOSE ? `The space station’s orbit here is ${Math.round(old)} days old, so its times can be off by a few minutes.` : '';
    const list = all.filter(e => type === 'all' || e.type === type), part = (title, es) => es.length ? `<h2>${title}</h2><ul>${es.map(e => { const [a, b, c] = tell(e), real = e.type === 'planet' ? e.date : (q => [q.year, q.month, q.day])(Night.parts(new Date(e.both ? e.both[0] : e.type === 'eclipse' || e.type === 'jupiter' ? e.t0 : e.t), site().tz)), away = Math.round((Date.UTC(real[0], real[1] - 1, real[2]) - today) / 864e5), loose = e.type === 'iss' && e.drift > 5; return `<li class="ev" data-k="${TINT[e.type]}"><button data-ev="${fest.list.indexOf(e)}" ${e.day ? 'disabled' : ''}><span class="date"><b>${real[2]}</b>${day(...real, { month: 'short' })}</span><span class="nm"><b>${a}</b><span class="t">${e.type === 'planet' ? '' : (away === 0 ? 'Tonight' : away === 1 ? 'Tomorrow' : day(...real, away > 300 ? { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' } : { weekday: 'short' })) + ', '}${e.type === 'planet' ? b : b[0].toLowerCase() + b.slice(1)}${loose ? ' <em>less certain</em>' : ''}</span><span>${c}</span></span></button></li>`; }).join('')}</ul>` : '';
    const none = type === 'iss' && old <= Iss.OLD ? 'No crossing you can see in the next 10 nights. They come in spells of a week or two.' : 'None in the time this page looks ahead.';
    $('e-rows').innerHTML = (say ? `<p class="empty">${say}</p>` : '') + (part('Tonight and before dawn', list.filter(e => days(e.date) <= 0)) + part('Next two weeks', list.filter(e => days(e.date) > 0 && days(e.date) < 15)) + part('Later', list.filter(e => days(e.date) >= 15)) || (fest.busy ? '' : say ? '' : `<p class="empty">${none}</p>`)) + (fest.busy ? '<p class="empty">Working out what is coming…</p>' : '');
    $('e-foot').innerHTML = `Press an event to see it on the map. The space station moves too fast for the telescope, so watch it with your eyes. The space station and Jupiter’s moons are shown 10 to 14 nights ahead, the Moon’s pairings 30, the rest a year. Meteor numbers are estimates from the International Meteor Organization’s 2027 calendar.${iss ? ` Orbit from ${iss.by}, ${new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(iss.epoch))}.` : ''}`;
  }
  $('e-kinds').onclick = e => { const b = e.target.closest('button'); if (b) { type = b.dataset.type; drawEvents(); } };
  $('e-rows').onclick = e => { const b = e.target.closest('[data-ev]'); if (!b) return; const v = fest.list[+b.dataset.ev], t = tonight(); offset = Math.round((Date.UTC(v.date[0], v.date[1] - 1, v.date[2]) - Date.UTC(t[0], t[1] - 1, t[2])) / 864e5); picked = null; follow = false; compute(); if (v.type !== 'planet') { f = Math.min(1, Math.max(0, night.frac(v.t))); live = false; } else if (byId[v.id].best) { f = night.frac(night.t(byId[v.id].best.i)); live = false; } picked = v.id && byId[v.id] ? v.id : null; go('sky'); };
  async function station() {                                       // the site's own copy, refreshed daily; a direct question when that is old
    let d = await json('data/iss.json').catch(() => null), k = Store.get('sky.iss', null); const use = x => { try { const l = Iss.load(x); if (!iss || l.epoch > iss.epoch) iss = { ...l, by: x.by }; } catch { /* unreadable */ } };
    if (d) use(d); if (k) use(k); if ((!iss || Iss.age(iss) > 2) && navigator.onLine && !noSky() && !(k && Date.now() - k.at < 432e5)) try { const x = await get('https://api.wheretheiss.at/v1/satellites/25544/tles'); k = { l1: x.line1, l2: x.line2, by: 'wheretheiss.at', at: Date.now() }; Store.put('sky.iss', k); use(k); } catch { /* keep what there is */ }
  }
  function mixSky(a) { const s = [[-18, [29, 27, 62]], [-12, [48, 52, 112]], [-6, [104, 100, 160]], [0, [236, 170, 140]]]; let i = 0; while (i < 2 && a > s[i + 1][0]) i++; const q = Math.min(1, Math.max(0, (a - s[i][0]) / (s[i + 1][0] - s[i][0]))); return `rgb(${s[i][1].map((v, j) => Math.round(v + (s[i + 1][1][j] - v) * q))})`; }
  const again = () => { compute(); frame(); };

  /* ---------- one object ---------- */
  let deepStars = null, eyeAt = 0, wide = false, close = false;
  const loadDeep = async () => { if (deepStars) return; const d = await json('data/deep.json'), b = Uint8Array.from(atob(d.b64), c => c.charCodeAt(0)), v = new DataView(b.buffer), n = d.n; deepStars = { n, ra: new Float32Array(n), de: new Float32Array(n), mag: new Float32Array(n) }; for (let i = 0; i < n; i++) { deepStars.ra[i] = v.getUint16(i * 5, true) / 65536 * 360; deepStars.de[i] = v.getInt16(i * 5 + 2, true) / 32767 * 90; deepStars.mag[i] = v.getUint8(i * 5 + 4) / 20; } };
  let bright = null;

  const id0 = o => o.id === 'Moon' ? 'Big and bright in any telescope' : `${(o.w * 60).toFixed(1)}″ across: how much disc there is to see`;
  function why(r) {
    const o = r.o, b = r.best; if (!b || !b.q) return o.v == null ? '<p>No catalogue gives a brightness for this one, so it has no rating.</p>' : '';
    const pl = o.k === 'p', at = { alt: r.alt[b.i], sun: night.sun[b.i], moon: night.moon[b.i], sep: Math.acos(Math.max(-1, Math.min(1, Night.dot(r.v, night.moon[b.i].v)))) * 57.2958 };
    const q = pl ? Rate.planet(o.id, o.w * 60, at.alt, cfg.scope, true, at.sun) : Rate.deep(o, at, site(), vs, cfg.scope, true), p = q.parts, moonUp = at.moon.alt > 0;
    const lines = pl ? [[id0(o), 0, p[0]], [`${Math.round(at.alt)}° high: lower means shakier air`, p[2], p[1]], ['Twilight', p[3], p[2]]] : [['On a dark night, straight up', 0, p[0]], [`Town lights (${(SKY.find(s => s[0] === site().sky) || SKY[1])[1].toLowerCase()})`, p[1], p[0]], [`${Math.round(at.alt)}° high instead of straight up`, p[2], p[1]], [moonUp ? `Moon ${Math.round(night.lit * 100)}% lit, ${Math.round(at.sep)}° away` : at.sun > -18 ? 'Twilight' : 'Moon is down', p[3], p[2]], [o.w / 60 > q.v.field ? 'Bigger than the view' : 'Small enough to pass for a star', p[4], p[3]]];
    return `<ul class="why">${lines.filter((l, i) => !i || Math.abs(l[2] - l[1]) >= .05 || (i < 4 && !pl)).map(([t, a, z], i) => `<li><span>${t}</span><span>${i ? (z - a < .05 ? '0' : '−' + (z - a).toFixed(1)) : z.toFixed(1)}</span><span class="w"><i class="${i ? 'lost' : ''}" style="left:${a * 10}%;width:${Math.max(0, z - a) * 10}%"></i></span></li>`).join('')}<li><span><b>Tonight's rating at ${hm(night.t(b.i))}</b></span><span>${b.score.toFixed(1)}</span><span class="w"><i style="left:0;width:${b.score * 10}%"></i></span></li></ul>${o.hand ? '<p class="soft">Catalogues give no usable brightness for this one, so its brightness is my own estimate.</p>' : o.k === 'm' ? `<p class="soft">Comets surprise. The brightness is a forecast that can be off by a magnitude or more, and the size assumes a typical glow. It is ${o.far.toFixed(2)} times as far from us as the Sun.</p>` : ''}`;
  }

  function chart(r) {                                              // height through the night
    const W = Math.min(560, $('sheet').clientWidth || 390) - 32, H = 170, L = 30, x = i => L + i / night.n * (W - L - 2), y = a => H - 22 - Math.max(0, a) / 90 * (H - 34), S = site(), up = [], tr = [];
    r.alt.forEach((a, i) => up.push(`${x(i).toFixed(1)},${y(a).toFixed(1)}`)); const mo = night.moon.map((m, i) => `${x(i).toFixed(1)},${y(m.alt).toFixed(1)}`);
    r.az.forEach((a, i) => tr.push(`${x(i).toFixed(1)},${y(r.o.k === 'p' ? Math.min(Night.floor(S, a), Math.max(5, Night.horizon(S, a))) : Night.floor(S, a)).toFixed(1)}`));
    const p = Night.parts(night.start, S.tz), first = +night.start - p.minute * 6e4 + 36e5, tk = []; for (let t = first; t < night.end; t += 36e5) { const h = Night.parts(new Date(t), S.tz).hour; if (h % 3 === 0) tk.push(`<text x="${x(night.frac(t) * night.n)}" y="${H - 4}" text-anchor="middle">${hm(new Date(t)).replace(':00', '')}</text>`); }
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Height above the horizon through the night" style="font:13px var(--font);fill:var(--soft)"><g stroke="var(--line)">${[0, 30, 60, 90].map(a => `<path d="M${L} ${y(a)}H${W}"/>`).join('')}</g>${[0, 30, 60, 90].map(a => `<text x="0" y="${y(a) + 4}">${a}°</text>`).join('')}${tk.join('')}<path d="M${L},${y(0)} L${tr.join(' ')} L${W - 2},${y(0)}Z" fill="var(--panel)"/>${r.o.id === 'Moon' ? '' : `<polyline points="${mo.join(' ')}" fill="none" stroke="var(--soft)" stroke-dasharray="2 5" stroke-linecap="round" stroke-width="1.6"/>`}${night.polar ? '' : ''}<polyline points="${up.join(' ')}" fill="none" stroke="var(--k)" stroke-width="3" stroke-linejoin="round"/>${r.best ? `<circle cx="${x(r.best.i)}" cy="${y(r.alt[r.best.i])}" r="6" fill="var(--k)" stroke="var(--bg)" stroke-width="2"/>` : ''}<path d="M${x(f * night.n)} 6V${y(0)}" stroke="var(--pick)" stroke-width="1.5" opacity=".7"/></svg><p class="soft">${r.o.id === 'Moon' ? '' : 'Dotted: the Moon. '}Shaded: too low, or behind your trees. White line: ${hm(time())}.</p>`;
  }

  function eye(r) {                                                // the view through the eyepiece, up is up
    const cv = $('eye'); if (!cv) return; const w = cv.clientWidth, dpr = Math.min(3, devicePixelRatio || 1), c = cv.getContext('2d'); cv.width = cv.height = w * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const v = vs[eyeAt] || vs[0], field = wide ? 10 : close ? r.o.w / 60 * (r.o.id === 'Jupiter' ? 30 : r.o.id === 'Saturn' ? 5 : 3) : v.field, R = w / 2 - 3, k = R / (Math.tan(field / 2 * Math.PI / 180)), i = r.spans.length && !upAt(r) ? r.best.i : idx(), t = night.t(i), m = Night.enu(t, site());
    const loc = q => [Night.dot(m[0], q), Night.dot(m[1], q), Night.dot(m[2], q)], sv = r.pos ? r.pos[i].v : r.v, ctr = loc(sv), hor = Math.hypot(ctr[0], ctr[1]) || 1e-9;
    const right = [ctr[1] / hor, -ctr[0] / hor, 0], upv = [-ctr[2] * ctr[0] / hor, -ctr[2] * ctr[1] / hor, hor], mode = wide ? 'true' : cfg.scope.view, sx = mode === 'true' ? 1 : -1, sy = mode === 'turned' ? -1 : 1;
    const put = q => { const e = loc(q), z = Night.dot(e, ctr); return z < .2 ? null : [w / 2 + sx * Night.dot(e, right) / z * k, w / 2 - sy * Night.dot(e, upv) / z * k]; };
    c.fillStyle = P.red ? '#0a0000' : '#07060d'; c.beginPath(); c.arc(w / 2, w / 2, R, 0, 7); c.fill(); c.save(); c.clip();
    const dot3 = Math.cos(field * .75 * Math.PI / 180), lim = wide ? 7.2 : 9.3, star = (q, mag) => { if (mag > lim || Night.dot(q, sv) < dot3) return; const p = put(q); if (!p) return; c.globalAlpha = mag > lim - 1.5 ? .6 : 1; c.beginPath(); c.arc(p[0], p[1], Math.max(.7, (wide ? 4.2 : 5.2) - .52 * mag), 0, 7); c.fill(); };
    c.fillStyle = P.star; for (const q of bright) star(q.v, q.mag);
    const c0 = Night.radec(sv); if (deepStars) { const d = deepStars, pad = field * .75 + .5; for (let j = 0; j < d.n; j++) if (Math.abs(d.de[j] - c0.de) < pad && d.mag[j] <= lim) star(Night.turn(night.rot, Night.vec(d.ra[j], d.de[j])), d.mag[j]); }
    c.globalAlpha = 1; const o = r.o, col = P[o.k], a = Night.radec(sv), off = (dn, de) => put(Night.vec(a.ra + de / 60 / Math.cos(a.de * Math.PI / 180), a.de + dn / 60)), at = put(sv);
    const n1 = off(1, 0), ang = Math.atan2(n1[1] - at[1], n1[0] - at[0]), e1 = off(0, 1), hand = Math.sign((n1[0] - at[0]) * (e1[1] - at[1]) - (n1[1] - at[1]) * (e1[0] - at[0])), arcmin = k * Math.PI / 180 / 60;
    c.strokeStyle = c.fillStyle = col; c.lineWidth = 1.5; c.save(); c.translate(at[0], at[1]);
    if (wide) { c.setLineDash([4, 4]); c.beginPath(); c.arc(0, 0, Math.max(6, v.field / 2 * 60 * arcmin), 0, 7); c.stroke(); }
    else if (o.k === 'p') { const rr = Math.max(1.6, o.w / 2 * arcmin); if (o.id === 'Moon') SkyMap.moon(c, rr, night.phase, P); else { c.beginPath(); c.arc(0, 0, rr, 0, 7); c.fill(); if (o.id === 'Saturn') { c.rotate(ang + Math.PI / 2); c.beginPath(); c.ellipse(0, 0, rr * 2.27, Math.max(.6, rr * 2.27 * Math.abs(Math.sin(o.ring * Math.PI / 180))), 0, 0, 7); c.stroke(); } } }
    else { c.rotate(ang + hand * (o.pa || 0) * Math.PI / 180); c.beginPath(); c.ellipse(0, 0, Math.max(2, o.w / 2 * arcmin), Math.max(2, (o.h || o.w) / 2 * arcmin), 0, 0, 7); const rr = Math.max(2, o.w / 2 * arcmin), gr = c.createRadialGradient(0, 0, 0, 0, 0, rr); gr.addColorStop(0, col); gr.addColorStop(.35, `color-mix(in srgb,${col} 45%,transparent)`); gr.addColorStop(1, `color-mix(in srgb,${col} 6%,transparent)`); c.fillStyle = gr; c.globalAlpha = o.k === 'c' ? .15 : .75; c.fill(); c.globalAlpha = 1; c.setLineDash([3, 3]); c.stroke(); }
    c.restore();
    if (o.id === 'Jupiter' && close) { c.font = `12px ${P.font}`; c.textAlign = 'center'; for (const q of Night.moons(t)) { const g = o.w / 2, p = off(q.y * g, -q.x * g); if (Math.hypot(q.x, q.y) < 1 && q.far > 0) continue; c.fillStyle = P.star; c.beginPath(); c.arc(p[0], p[1], 2.1, 0, 7); c.fill(); c.fillStyle = P.soft; c.fillText(q.n, p[0], p[1] + (q.n[0] === 'E' || q.n[0] === 'C' ? -9 : 17)); } }
    c.restore(); c.strokeStyle = P.rim; c.lineWidth = 2; c.beginPath(); c.arc(w / 2, w / 2, R, 0, 7); c.stroke();
    const mag = Math.round(v.mag), look = o.w * v.mag / 31, share = o.w / 60 / v.field; $('eye-t').textContent = close ? (o.id === 'Jupiter' ? 'Jupiter and its four big moons at ' + hm(t) + ', enlarged.' : o.id === 'Saturn' ? `Enlarged. The rings are tilted ${Math.abs(o.ring).toFixed(0)}° toward us.` : `Enlarged. ${Math.round(o.lit * 100)}% of the disc is lit.`) + (mode === 'mirror' ? ' Left and right are swapped, as in a diagonal.' : '') : wide ? `10° of sky as your eyes see it. The dashed circle is the view at ${mag}×.` : `${mag}×, ${v.field.toFixed(2)}° wide. ` + (o.k === 'p' && o.id !== 'Moon' ? `The disc looks about ${look >= 1.3 ? look.toFixed(1) + ' times as wide as' : look >= .85 ? 'as wide as' : Math.max(5, Math.round(look * 20) * 5) + '% as wide as'} the Moon does without a telescope.` : share > 1 ? `It is ${share.toFixed(1)} times wider than this view, so you see part of it.` : `It covers about ${Math.max(1, Math.round(share * 100))}% of the view across.`) + ` ${mode === 'mirror' ? 'Left and right are swapped, as in a diagonal.' : mode === 'turned' ? 'Upside down, as in most reflectors.' : ''}`;
  }
  const eyeButtons = () => `<div class="seg" id="eyes">${byId[picked].o.k === 'p' && picked !== 'Moon' ? `<button data-eye="close" aria-pressed="${close}">Close-up</button>` : ''}${vs.map((v, i) => `<button data-eye="${i}" aria-pressed="${!wide && !close && i === eyeAt}">${v.mm} mm, ${Math.round(v.mag)}×</button>`).join('')}<button data-eye="wide" aria-pressed="${wide}">Wide, 10°</button></div>`;

  const hms = ra => { const m = Math.round(ra * 4 * 10) / 10; return `${Math.floor(m / 60)}h ${(m % 60).toFixed(1)}m`; }, dms = d => { const m = Math.round(Math.abs(d) * 60); return `${d < 0 ? '−' : '+'}${Math.floor(m / 60)}° ${String(m % 60).padStart(2, '0')}′`; };
  function sheet(id) {
    const r = byId[id]; if (!r) return; if (picked !== id) { wide = false; close = r.o.k === 'p' && id !== 'Moon'; eyeAt = r.best?.q?.v ? Math.max(0, vs.findIndex(v => v.mm === r.best.q.v.mm)) : 0; } picked = id; map();
    const o = r.o, b = r.best, m = Store.marks[id] || {}, scored = b && b.q, i = idx(), here = altNow(r), eq = Night.radec(r.pos ? r.pos[i].v : r.v);
    const rs = o.k === 'p' ? (() => { const g = d => { const x = Astronomy.SearchRiseSet(id, night.obs, d, new Date(+night.start - 36e5 * 6), 1); return x && x.date; }; return { rise: g(1), set: g(-1) }; })() : Night.riseset(r.v, night);
    const when = !r.spans.length ? (r.top < (site().low ?? 10) ? `Never gets high enough to see from ${esc(site().name)}.` : 'Not up while the sky is dark tonight.') : `Out ${span(r)}. Best at <b>${hm(night.t(b.i))}</b>, ${Math.round(r.alt[b.i])}° high in the ${WAYS[way(r.az[b.i])][0]}.`;
    const yr = id === 'Moon' || o.k === 'm' ? null : Night.year(o, site(), cfg.scope, vs, night.date[0]), con = o.c && names[o.c];
    const goto_ = o.k === 'p' ? 'Pick it from the planet list' : o.k === 'm' ? 'Enter the position below' : [o.id.replace(/^M(\d)/, 'M $1'), o.x].filter(Boolean).join(' or ');
    $('sheet').dataset.k = o.k; $('sheet').dataset.id = id; $('sheet').innerHTML = `<div class="bar-top"><button data-close>‹ Back to the list</button></div>
      <div class="hero"><div><h2 id="s-name">${esc(label(o))}</h2><p>${esc([o.n && !'pm'.includes(o.k) ? o.id : '', o.x, o.t, con ? 'in ' + con : ''].filter(Boolean).join(' · '))}</p></div>${scored ? `<div class="score"><b>${b.score.toFixed(b.score >= 9.95 ? 0 : 1)}</b>${word(b.score)}</div>` : ''}</div>
      <div class="acts"><button id="want" aria-pressed="${!!m.want}">${m.want ? 'On my list' : 'Add to my list'}</button><button id="seen" aria-pressed="${!!m.seen}">${m.seen ? 'Seen ' + esc(day(...m.seen.split('-').map(Number), { month: 'short', day: 'numeric' })) : 'Mark as seen'}</button></div>
      <div class="blk" id="note-b" ${m.seen || m.note ? '' : 'hidden'}><label for="note" class="soft">What you saw</label><textarea id="note" rows="2">${esc(m.note || '')}</textarea></div>
      <div class="blk"><h3>When</h3><p>${when}</p>${r.alt ? chart(r) : ''}</div>
      ${scored ? `<div class="blk"><h3>Why it rates ${b.score.toFixed(1)}</h3>${why(r)}</div>` : ''}
      <div class="blk"><h3>In the eyepiece</h3><canvas id="eye" role="img" aria-label="Simulated view"></canvas>${eyeButtons()}<p class="soft" id="eye-t" style="margin-top:8px"></p></div>
      <div class="blk"><h3>Point the telescope</h3><div class="facts">${cfg.scope.goto ? `<div style="grid-column:1/-1"><span>On the hand control</span>${esc(goto_)}</div>` : ''}<div><span>Right ascension, today</span>${hms(eq.ra)}</div><div><span>Declination, today</span>${dms(eq.de)}</div>${here ? `<div><span>Height at ${hm(time())}</span>${here.alt < 0 ? 'Below the horizon' : Math.round(here.alt) + '°'}</div><div><span>Direction at ${hm(time())}</span>${Math.round(here.az)}°, ${WAYS[way(here.az)][0]}</div>` : ''}${rs.up ? `<div><span>Rises and sets</span>${rs.up === 'always' ? 'Never sets here' : 'Never rises here'}</div>` : `<div><span>Rises</span>${rs.rise ? hm(rs.rise) : '–'}</div><div><span>Sets</span>${rs.set ? hm(rs.set) : '–'}</div>`}${o.v != null ? `<div><span>Magnitude</span>${minus(o.v)}</div>` : ''}${o.w ? `<div><span>Size</span>${o.k === 'p' && id !== 'Moon' ? (o.w * 60).toFixed(1) + '″' : o.w + (o.h ? ' × ' + o.h : '') + '′'}</div>` : ''}</div></div>
      ${yr ? `<div class="blk"><h3>Through the year</h3><p>${yearLine(yr, night.date[0])}</p><div class="yr">${yr.map((x, j) => `<div><i style="height:${Math.min(100, x.hours / 10 * 100)}%;opacity:${x.best ? .25 + .075 * x.best : .2}"></i></div>`).join('')}${'JFMAMJJASOND'.split('').map((l, j) => `<span class="${j + 1 === night.date[1] ? 'cur' : ''}">${l}</span>`).join('')}</div><p class="soft">Taller: more dark hours with it up. Brighter: better view. Mid-month, no Moon.</p></div>` : ''}<footer></footer>`;
    if (!$('sheet').open) $('sheet').showModal(); $('sheet').scrollTop = 0; $('sheet').focus();
    bright = starList; eye(r); loadDeep().then(() => picked === id && eye(r)).catch(() => {});
  }
  const yearLine = (y, yy) => { const top = Math.max(...y.map(x => x.hours)); if (!top) return `Not well placed from here in ${yy}.`; const good = y.map((x, i) => x.hours >= top * .8 ? i : -1).filter(i => i >= 0), n = i => day(2000, i + 1, 1, { month: 'long' }); if (good.length === 12) return 'Well placed all year.'; let s = good.find(i => !good.includes((i + 11) % 12)), e = s; while (good.includes((e + 1) % 12)) e = (e + 1) % 12; return `Most time with it: ${s === e ? n(s) : n(s) + ' to ' + n(e)}.`; };
  $('sheet').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const id = picked, r = byId[id];
    if ('close' in b.dataset) return $('sheet').close();
    if (b.id === 'want') { const m = Store.mark(id, { want: !Store.marks[id]?.want }); b.setAttribute('aria-pressed', m.want); b.textContent = m.want ? 'On my list' : 'Add to my list'; list(); }
    if (b.id === 'seen') { const p = Night.parts(new Date(), site().tz), m = Store.mark(id, { seen: Store.marks[id]?.seen ? '' : [p.year, p.month, p.day].join('-') }); b.setAttribute('aria-pressed', !!m.seen); b.textContent = m.seen ? 'Seen ' + day(...m.seen.split('-').map(Number), { month: 'short', day: 'numeric' }) : 'Mark as seen'; $('note-b').hidden = !m.seen && !m.note; list(); }
    if (b.dataset.eye) { wide = b.dataset.eye === 'wide'; close = b.dataset.eye === 'close'; if (!wide && !close) eyeAt = +b.dataset.eye; $('eyes').outerHTML = eyeButtons(); eye(r); }
  });
  let typing; $('sheet').addEventListener('input', e => { if (e.target.id === 'note') { const id = picked, v = e.target.value; clearTimeout(typing); typing = setTimeout(() => Store.mark(id, { note: v }), 400); } });
  $('sheet').addEventListener('change', e => { if (e.target.id === 'note') { clearTimeout(typing); Store.mark(picked, { note: e.target.value }); } });
  $('sheet').addEventListener('close', () => { const li = document.querySelector(`.row[data-id="${CSS.escape(picked)}"] button`); li?.focus({ preventScroll: true }); });

  /* ---------- settings ---------- */
  let cities = null, towns = null; const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/æ/g, 'ae').replace(/ß/g, 'ss');
  function settings() {
    const s = site(), c = cfg.scope, sel = (id, opts, v) => `<select id="${id}">${opts.map(([k, n]) => `<option value="${k}" ${String(k) === String(v) ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
    $('set').innerHTML = `<div class="bar-top"><h2 id="set-h">Settings</h2><button data-close>Done</button></div>
    <div class="blk"><h3>Where you observe</h3><div>${cfg.places.map((p, i) => `<div class="pl"><button data-at="${i}" aria-pressed="${i === cfg.at}">${esc(p.name)}</button>${cfg.places.length > 1 ? `<button data-drop="${i}" aria-label="Remove ${esc(p.name)}">Remove</button>` : ''}</div>`).join('')}</div>
      <label class="f" for="city">Add a place<input id="city" type="search" placeholder="Town, or latitude, longitude" autocomplete="off"></label><div id="hits"></div>${navigator.geolocation && !location.hostname.includes('claude') ? '<button id="gps" style="margin-top:8px">Use where I am now</button>' : ''}
      <label class="f" for="sky-s">Sky at ${esc(s.name)}${sel('sky-s', SKY, s.sky)}</label><p class="soft" style="margin-top:6px">City: only the brightest stars. Suburb: the Milky Way is lost or just hinted at. Country: the Milky Way is plain to see.</p></div>
    <div class="blk"><h3>Trees and roofs at ${esc(s.name)}</h3><p class="soft">How high they reach in each direction. A fist at arm's length covers about 10°. Objects count as out only once they clear them.</p>${WAYS.map(([n], i) => `<label class="tree" for="t${i}"><span>${n[0].toUpperCase() + n.slice(1)}</span><input id="t${i}" data-tree="${i}" type="range" min="0" max="60" step="5" value="${s.trees?.[i] || 0}"><span>${s.trees?.[i] || 0}°</span></label>`).join('')}</div>
    <div class="blk"><h3>Telescope</h3><label class="f" for="sc-n">Name<input id="sc-n" value="${esc(c.name)}"></label><div class="two"><label class="f" for="sc-a">Aperture, mm<input id="sc-a" type="number" inputmode="decimal" min="20" max="1000" value="${c.aperture}"></label><label class="f" for="sc-f">Focal length, mm<input id="sc-f" type="number" inputmode="decimal" min="50" max="10000" value="${c.focal}"></label></div>
      <label class="f" for="sc-g">Mount${sel('sc-g', [['1', 'Finds objects itself'], ['', 'Pointed by hand']], c.goto ? '1' : '')}</label><label class="f" for="sc-v">The view through it${sel('sc-v', [['mirror', 'Right way up, left and right swapped'], ['turned', 'Upside down'], ['true', 'As your eyes see it']], c.view)}</label></div>
    <div class="blk"><h3>Eyepieces</h3>${c.eyepieces.map((e, i) => `<div class="pl"><button disabled style="opacity:1;cursor:default">${e.mm} mm, ${e.afov}° wide: ${Math.round(c.focal / e.mm)}×</button>${c.eyepieces.length > 1 ? `<button data-ep="${i}" aria-label="Remove ${e.mm} mm">Remove</button>` : ''}</div>`).join('')}
      <div class="two"><label class="f" for="ep-m">Focal length, mm<input id="ep-m" type="number" inputmode="decimal" min="2" max="60" placeholder="10"></label><label class="f" for="ep-a">Apparent field, degrees<input id="ep-a" type="number" inputmode="decimal" min="20" max="120" value="50"></label></div><button id="ep-add" style="margin-top:10px">Add eyepiece</button><p class="soft" id="ep-msg" style="margin-top:8px">Ratings use whichever eyepiece shows an object best. Plössls are about 50° wide.</p></div>
    <div class="blk"><h3>How the ratings work</h3><p class="soft">For each object the page works out the contrast between it and the sky in your eyepiece, and compares that with the faintest contrast an eye can see, using <a href="https://arxiv.org/abs/1405.4209" target="_blank" rel="noopener">Crumey's threshold model</a>. Sky brightness adds town lights, twilight and moonlight. Open clusters are judged by their brighter stars, planets by size and height. A rating of 0 means the eye can't reach it. It assumes clear, steady air, so check the clouds too.</p></div>
    <div class="blk"><h3>Clouds and comets</h3><p class="soft">The pale strip along the top of the night bar is cloud cover by hour: brighter means more cloud. To get it, your phone sends Open-Meteo your place, rounded to a tenth of a degree. Your places, telescope, list and notes stay on this device. Comet orbits come from the Minor Planet Center, refreshed twice a week${comets.date ? ', last on ' + esc(comets.date) : ''}.</p></div>
    <div class="blk"><h3>Credits</h3><p class="soft">Sun, Moon and planets: Astronomy Engine by Don Cross (MIT). Nebulae, galaxies and clusters: OpenNGC by Mattia Verga (CC BY-SA 4.0), with fixes; Messier brightness and constellation lines from d3-celestial by Olaf Frohn (BSD). Stars: HYG database by David Nash (CC BY-SA 4.0). Towns: GeoNames (CC BY 4.0). Clouds: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>), read between the hours. Comets: Minor Planet Center. The changed object and star files are shared under CC BY-SA 4.0 too.</p></div><footer></footer>`;
    if (!$('set').open) $('set').showModal();
  }
  let hits = [], redo; const soon = () => { clearTimeout(redo); redo = setTimeout(again, 150); };
  $('open-set').onclick = settings; $('where').onchange = e => { if (e.target.value === 'add') { e.target.value = cfg.at; return settings(); } cfg.at = +e.target.value; save(); again(); };
  $('set').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset, y = $('set').scrollTop, done = () => { save(); settings(); $('set').scrollTop = y; again(); };
    if ('close' in d) return $('set').close();
    if (d.at) { cfg.at = +d.at; done(); } if (d.drop) { cfg.places.splice(+d.drop, 1); cfg.at = Math.max(0, Math.min(cfg.places.length - 1, cfg.at - (cfg.at >= +d.drop ? 1 : 0))); done(); }
    if (d.hit) { cfg.places.push({ ...hits[+d.hit], sky: 19.3, trees: null }); if (example) cfg.places.splice(0, cfg.places.length - 1); cfg.at = cfg.places.length - 1; done(); $('set').scrollTop = 0; }
    if (d.ep) { cfg.scope.eyepieces.splice(+d.ep, 1); done(); }
    if (b.id === 'gps') { b.textContent = 'Finding you…'; navigator.geolocation.getCurrentPosition(p => { $('city').value = `${p.coords.latitude.toFixed(2)}, ${p.coords.longitude.toFixed(2)}`; $('city').dispatchEvent(new Event('input', { bubbles: true })); b.textContent = 'Found. Press the place above.'; }, () => { b.textContent = 'Your phone did not share a location'; }, { timeout: 15000, maximumAge: 6e5 }); return; }
    if (b.id === 'ep-add') { const mm = +$('ep-m').value, a = +$('ep-a').value; if (!(mm >= 2 && mm <= 60 && a >= 20 && a <= 120)) { $('ep-msg').textContent = 'Enter a focal length from 2 to 60 mm and a field from 20 to 120 degrees.'; return; } cfg.scope.eyepieces.push({ mm, afov: a }); cfg.scope.eyepieces.sort((p, q) => q.mm - p.mm); done(); }
  });
  $('set').addEventListener('input', async e => {
    const t = e.target, s = site();
    if (t.dataset.tree) { s.trees ??= Array(8).fill(0); s.trees[+t.dataset.tree] = +t.value; t.nextElementSibling.textContent = t.value + '°'; save(); soon(); }
    if (t.id === 'city') {
      if (!cities) {                                                 // read the box again once the towns are here: typing goes on meanwhile
        $('hits').innerHTML = '<p class="soft">Loading towns…</p>';
        try { towns ??= json('data/cities.json').then(c => { for (const x of c.c) x.push(plain(x[0])); cities = c; }); await towns; } catch { towns = null; $('hits').innerHTML = '<p class="soft">The town list did not load. Check your connection and type again.</p>'; return; }
      }
      const q = plain(t.value.trim()), xy = q.match(/^(-?\d+(?:\.\d+)?)[°\s,]+(-?\d+(?:\.\d+)?)°?$/); if (q.length < 2) { hits = []; $('hits').innerHTML = ''; return; }
      if (xy) { const la = +xy[1], lo = +xy[2]; if (Math.abs(la) > 90 || Math.abs(lo) > 180) return; let b = null, bd = 1e9; for (const c of cities.c) { const w = Math.hypot(c[2] - la, (((c[3] - lo + 540) % 360) - 180) * Math.cos(la * .01745)); if (w < bd) { bd = w; b = c; } } hits = [{ name: bd < .12 ? b[0] : bd < .5 ? 'Near ' + b[0] : `${la}, ${lo}`, lat: la, lon: lo, tz: cities.z[b[4]] }]; }
      else { const [n, st] = q.split(',').map(x => x.trim()); hits = cities.c.filter(c => c[5].startsWith(n) && (!st || c[1].toLowerCase().startsWith(st.slice(0, 2)))).slice(0, 6).map(c => ({ name: c[0], where: c[1], lat: c[2], lon: c[3], tz: cities.z[c[4]] })); }
      $('hits').innerHTML = hits.length ? hits.map((h, i) => `<button data-hit="${i}">${esc(h.name)}${h.where ? ', ' + esc(h.where) : ''}</button>`).join('') : '<p class="soft">No town by that name here. Latitude and longitude work too, like 40.71, -74.01.</p>';
    }
  });
  $('set').addEventListener('change', e => {
    const t = e.target, c = cfg.scope, num = (k, lo, hi) => { const v = +t.value; if (v >= lo && v <= hi) c[k] = v; else t.value = c[k]; };
    if (t.id === 'sky-s') site().sky = +t.value; else if (t.id === 'sc-n') c.name = t.value.trim() || 'telescope'; else if (t.id === 'sc-a') num('aperture', 20, 1000); else if (t.id === 'sc-f') num('focal', 50, 10000); else if (t.id === 'sc-g') c.goto = !!t.value; else if (t.id === 'sc-v') c.view = t.value; else return;
    save(); soon();
  });

  /* ---------- controls ---------- */
  let queued = false; const lazy = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; tick(); }); } };
  $('slide').addEventListener('input', e => { f = e.target.value / 1000; live = false; lazy(); });
  $('slide').addEventListener('change', () => only && list());
  const step = n => { offset += n; again(); }; $('prev').onclick = () => step(-1); $('next').onclick = () => step(1);
  $('now').onclick = () => { offset = 0; again(); };
  $('kinds').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'only') { only = !only; b.setAttribute('aria-pressed', only); return list(); } kind = b.dataset.kind; $('find').value = ''; for (const x of $('kinds').children) if (x.id !== 'only') x.setAttribute('aria-pressed', x === b); list(); };
  $('sort').onchange = list; let wait; $('find').oninput = () => { clearTimeout(wait); wait = setTimeout(list, 120); };
  $('rows').onclick = e => { const ps = e.target.closest('[data-pass]'); if (ps) return showPass(passes[+ps.dataset.pass]); const m = e.target.closest('[data-more]'); if (m) { open[m.dataset.more] = true; return list(); } const li = e.target.closest('.row'); if (li) sheet(li.dataset.id); };
  $('red').onclick = () => { const on = !('red' in document.documentElement.dataset); if (on) document.documentElement.dataset.red = ''; else delete document.documentElement.dataset.red; $('red').setAttribute('aria-pressed', on); Store.put('sky.red', on); P = pal(); frame(); };
  if (Store.get('sky.red', false)) { document.documentElement.dataset.red = ''; $('red').setAttribute('aria-pressed', true); P = pal(); }

  const cv = $('map'), big = () => document.body.classList.contains('full');
  function full(on) { document.body.classList.toggle('full', on); $('full').textContent = on ? 'Close' : 'Full map'; const keep = follow, z = SkyMap.zoom; SkyMap.reset(); SkyMap.resize(); if (keep) { const r = byId[picked]; SkyMap.at(time(), site()); SkyMap.glide(vecNow(r), altNow(r).az, z, 0); } map(); }
  $('full').onclick = () => full(!big()); addEventListener('keydown', e => e.key === 'Escape' && big() && !$('sheet').open && full(false));
  const loose = () => { if (follow) { follow = false; $('pk-zoom').textContent = 'Zoom in'; } };      // once you move the map yourself, it stops following the object
  const faced = () => { $('face').textContent = 'Facing ' + WAYS[way(SkyMap.turned)][0]; const far = SkyMap.zoom > 1.02; $('level').hidden = !far && Math.abs(SkyMap.turned - 180) < 1; $('level').textContent = far ? 'Whole sky' : 'Straighten'; };      // the direction at the bottom of the map
  $('face').onclick = () => { loose(); SkyMap.face((Math.floor(SkyMap.turned / 90 + .01) + 1) * 90); faced(); };
  $('level').onclick = wholeSky; $('pk-zoom').onclick = () => follow ? wholeSky() : zoomTo(); $('align').onclick = e => { const b = e.target.closest('[data-star]'); if (!b) return; const n = b.dataset.star, id = byId[n] ? n : 'star:' + n; if (picked === id) { picked = null; if (follow) wholeSky(); } else choose(id); tick(); if (cv.getBoundingClientRect().top < 0) scrollTo(0, 0); };
  $('pk-more').onclick = () => { if (picked === 'ISS') { type = 'iss'; go('events'); } else sheet(picked); };
  $('in').onclick = () => { loose(); SkyMap.scale(1.5); map(); }; $('out').onclick = () => { loose(); SkyMap.scale(1 / 1.5); map(); };
  const pts = new Map(); let moved = 0, slack = 0;                  // slack: how far two fingers must turn before the map does
  let turnBy = 0; cv.addEventListener('touchstart', e => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });      // two fingers turn the map, one still scrolls the page
  cv.addEventListener('touchmove', e => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });
  const xy = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  cv.addEventListener('pointerdown', e => { if (!pts.size) moved = 0; pts.set(e.pointerId, xy(e)); if (pts.size > 1) { moved = 99; slack = big() ? 7 : 2; } if (big() || pts.size > 1) for (const k of pts.keys()) try { cv.setPointerCapture(k); } catch { /* that finger has left */ } });
  cv.addEventListener('pointermove', e => {
    const a = pts.get(e.pointerId); if (!a) return; const b = xy(e); moved += Math.hypot(b[0] - a[0], b[1] - a[1]);
    const other = pts.size === 2 && [...pts].find(([k]) => k !== e.pointerId)[1];
    if (other) {
      let d = (Math.atan2(b[1] - other[1], b[0] - other[0]) - Math.atan2(a[1] - other[1], a[0] - other[0])) * 180 / Math.PI; d -= 360 * Math.round(d / 360);
      if (slack > 0) { turnBy += d; if (Math.abs(turnBy) > slack) { slack = 0; turnBy = 0; } } else { loose(); SkyMap.twist(d, (b[0] + other[0]) / 2, (b[1] + other[1]) / 2); faced(); }
    } else turnBy = 0;
    if (big() && moved > 9) { loose(); const o = [...pts].find(([k]) => k !== e.pointerId); if (o) { const q = o[1], d0 = Math.hypot(a[0] - q[0], a[1] - q[1]), d1 = Math.hypot(b[0] - q[0], b[1] - q[1]); if (d0 > 10) SkyMap.scale(d1 / d0, (b[0] + q[0]) / 2, (b[1] + q[1]) / 2), faced(); SkyMap.pan((b[0] - a[0]) / 2, (b[1] - a[1]) / 2); } else SkyMap.pan(b[0] - a[0], b[1] - a[1]); }
    pts.set(e.pointerId, b);
  });
  cv.addEventListener('pointerup', e => { const n = pts.size; pts.delete(e.pointerId); if (big() && moved > 9) map(); if (n === 1 && moved < 9) { const id = SkyMap.near(...xy(e)); if (id) choose(id); else if (picked) { picked = null; if (follow) wholeSky(); else map(); } for (const b of $('align').querySelectorAll('[data-star]')) b.setAttribute('aria-pressed', picked === b.dataset.star || picked === 'star:' + b.dataset.star); } });
  cv.addEventListener('pointercancel', e => pts.delete(e.pointerId));
  cv.addEventListener('wheel', e => { if (big()) { e.preventDefault(); loose(); SkyMap.scale(Math.exp(-e.deltaY / 400), ...xy(e)); } }, { passive: false });

  /* ---------- start ---------- */
  let starList, names = {};
  try {
    const [d, s, l, m] = await Promise.all(['dso', 'stars', 'lines', 'mw'].map(n => json(`data/${n}.json`))); dso = d; names = Object.fromEntries(Object.entries(l.c).map(([k, v]) => [k, v[0]]));
    SkyMap.init(cv); SkyMap.load(s, l, m); starList = s.s.map((x, i) => ({ j: Night.vec(x[0], x[1]), mag: x[2], n: s.n[i] }));
  } catch (e) { $('sum').textContent = 'The star files did not load. Check your connection and open the page again.'; return; }
  try { const c = await json('data/comets.json'); comets = c.comets; comets.date = c.updated; } catch { /* no comets this time */ }
  const late = station(); await Promise.race([late, new Promise(r => setTimeout(r, 1200))]); late.then(() => { if (iss && !passes.length) { const q = f, l = live; compute(); f = q; live = l; if (passes.length || tab === 'events') frame(); } });
  const turnStars = () => { for (const q of starList) q.v = Night.turn(night.rot, q.j); }; const was = compute; compute = () => { was(); turnStars(); };
  compute(); frame();
  const ro = new ResizeObserver(() => { SkyMap.resize(); map(); if ($('sheet').open && !byId[picked].iss) eye(byId[picked]); }); ro.observe(cv);
  document.fonts?.ready.then(() => map());
  setInterval(() => { if (document.hidden) return; if (!offset && Date.now() > night.end) return again(); if (live) { f = night.frac(Date.now()); lazy(); } }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !offset && (live || Date.now() > night.end)) { if (Date.now() > night.end) again(); else { f = night.frac(Date.now()); lazy(); } } });
  setInterval(() => { if (!document.hidden && live && tab === 'sky' && cross(Date.now(), 0)) { f = night.frac(Date.now()); map(); } }, 1000);      // the space station moves while you watch
  Store.connect(list);
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !location.hostname.includes('claude')) navigator.serviceWorker.register('sw.js').catch(() => {});      // works without a signal once opened
})();
