"""Writes data/comets.json: the comets that may be bright enough for a small telescope in the coming weeks.
Orbits and brightness formulas come from the Minor Planet Center. Standard library only.
Usage: comets.py <out.json> [a local copy of CometEls.txt]"""
import json, math, sys, urllib.request
from datetime import datetime, timezone
URL = 'https://www.minorplanetcenter.net/iau/MPCORB/CometEls.txt'
K2 = 0.01720209895 ** 2
FAINT = 13

def jd(y, m, d):
    a = (14 - m) // 12; y2 = y + 4800 - a; m2 = m + 12 * a - 3; day = math.floor(d)
    return day + (153 * m2 + 2) // 5 + 365 * y2 + y2 // 4 - y2 // 100 + y2 // 400 - 32045 - .5 + (d - day)

def parse(line):
    f = lambda a, b: line[a - 1:b].strip()
    return {'n': f(103, 158), 'T': round(jd(int(f(15, 18)), int(f(20, 21)), float(f(23, 29))), 4), 'q': float(f(31, 39)), 'e': float(f(42, 49)),
            'w': float(f(52, 59)), 'o': float(f(62, 69)), 'i': float(f(72, 79)), 'H': float(f(92, 95)), 'k': float(f(97, 100))}

def stumpff(z):
    if abs(z) < 1e-3: return 1 - z / 2 + z * z / 24, 1 - z / 6 + z * z / 120, .5 - z / 24 + z * z / 720, 1 / 6 - z / 120 + z * z / 5040
    if z > 0: s = math.sqrt(z); return math.cos(s), math.sin(s) / s, (1 - math.cos(s)) / z, (s - math.sin(s)) / s ** 3
    s = math.sqrt(-z); return math.cosh(s), math.sinh(s) / s, (math.cosh(s) - 1) / -z, (math.sinh(s) - s) / s ** 3

def place(c, t):
    """Position around the Sun at Julian date t, in AU, ecliptic of 2000. One formula for every kind of orbit."""
    q, e, dt = c['q'], c['e'], t - c['T']; beta = K2 * (1 - e) / q; s = dt / q
    lo, hi = (0, abs(dt) / q + 1e-9); sign = 1 if dt >= 0 else -1; s = min(hi, (6 * abs(dt) / K2) ** (1 / 3) + 1e-9)
    for _ in range(80):
        c0, c1, c2, c3 = stumpff(beta * s * s); err = q * s * c1 + K2 * s ** 3 * c3 - abs(dt); r = q * c0 + K2 * s * s * c2
        if err > 0: hi = s
        else: lo = s
        n = s - err / r; n = n if lo < n < hi else (lo + hi) / 2
        if abs(n - s) < 1e-12 * max(1, s): break
        s = n
    c0, c1, c2, c3 = stumpff(beta * s * s); x = q - K2 * s * s * c2; y = (abs(dt) - K2 * s ** 3 * c3) * math.sqrt(K2 * (1 + e) / q) * sign
    w, o, i = (math.radians(c[k]) for k in 'woi'); cw, sw, co, so, ci, si = math.cos(w), math.sin(w), math.cos(o), math.sin(o), math.cos(i), math.sin(i)
    return (x * (co * cw - so * sw * ci) + y * (-co * sw - so * cw * ci), x * (so * cw + co * sw * ci) + y * (-so * sw + co * cw * ci), x * sw * si + y * cw * si)

def earth(t):
    """Good to about 0.0001 AU, plenty for choosing."""
    d = t - 2451545; g = math.radians(357.529 + .98560028 * d); l = math.radians(280.459 + .98564736 * d + 1.915 * math.sin(g) + .02 * math.sin(2 * g)); r = 1.00014 - .01671 * math.cos(g)
    return -r * math.cos(l), -r * math.sin(l), 0

def mag(c, t):
    p = place(c, t); far = math.dist(p, earth(t)); return c['H'] + 5 * math.log10(far) + 2.5 * c['k'] * math.log10(math.hypot(*p))

if __name__ == '__main__':
    if len(sys.argv) > 2: text = open(sys.argv[2], encoding='utf-8', errors='replace').read()
    else: text = urllib.request.urlopen(urllib.request.Request(URL, headers={'User-Agent': 'sky-page-updater'}), timeout=60).read().decode('utf-8', 'replace')
    rows, bad = [], 0
    for line in text.splitlines():
        if not line.strip(): continue
        try: rows.append(parse(line))
        except ValueError: bad += 1                                 # no brightness listed, or a broken line
    if len(rows) < 300: sys.exit(f'Only {len(rows)} comets read, so the last list stays.')
    now = datetime.now(timezone.utc); t = now.timestamp() / 86400 + 2440587.5; keep = []
    for c in rows:
        m = min(mag(c, t + d) for d in range(-7, 75, 7))
        if m <= FAINT: keep.append((m, c))
    keep = [c for _, c in sorted(keep, key=lambda x: x[0])]
    json.dump({'updated': now.strftime('%Y-%m-%d'), 'comets': keep}, open(sys.argv[1], 'w'), ensure_ascii=False, separators=(',', ':'))
    print(len(rows), 'comets read,', bad, 'left out,', len(keep), 'kept:', ', '.join(c['n'] for c in keep[:12]))
