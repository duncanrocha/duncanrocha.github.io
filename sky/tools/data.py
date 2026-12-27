"""Builds site/data from the catalogues. Usage: data.py <folder with NGC.csv, addendum.csv> <hyg.csv> <d3-celestial data folder> <out>"""
import csv, json, sys, re, base64, struct, math
src, hyg, d3, out = sys.argv[1:5]
rows = [r for f in ('NGC.csv', 'addendum.csv') for r in csv.DictReader(open(f'{src}/{f}'), delimiter=';')]
seds = {int(f['id'][1:]): f['properties'] for f in json.load(open(f'{d3}/messier.json'))['features']}
num = lambda s: float(s) if s else None
deg = lambda s, k: (lambda p: (-1 if s[0] == '-' else 1) * k * (p[0] + p[1] / 60 + p[2] / 3600))([abs(float(x)) for x in s.split(':')])

NAMES = {'M1':'Crab Nebula','M6':'Butterfly Cluster','M7':"Ptolemy's Cluster",'M8':'Lagoon Nebula','M11':'Wild Duck Cluster','M13':'Hercules Cluster','M16':'Eagle Nebula','M17':'Swan Nebula','M20':'Trifid Nebula','M24':'Sagittarius Star Cloud','M27':'Dumbbell Nebula','M31':'Andromeda Galaxy','M33':'Triangulum Galaxy','M42':'Orion Nebula','M43':"De Mairan's Nebula",'M44':'Beehive Cluster','M45':'Pleiades','M51':'Whirlpool Galaxy','M57':'Ring Nebula','M63':'Sunflower Galaxy','M64':'Black Eye Galaxy','M76':'Little Dumbbell Nebula','M81':"Bode's Galaxy",'M82':'Cigar Galaxy','M83':'Southern Pinwheel Galaxy','M97':'Owl Nebula','M101':'Pinwheel Galaxy','M104':'Sombrero Galaxy','M102':'Spindle Galaxy',
'NGC 869':'Double Cluster, west half','NGC 884':'Double Cluster, east half','NGC 457':'Owl Cluster','NGC 7789':"Caroline's Rose",'NGC 2392':'Eskimo Nebula','NGC 3242':'Ghost of Jupiter','NGC 7009':'Saturn Nebula','NGC 7662':'Blue Snowball','NGC 6543':"Cat's Eye Nebula",'NGC 6826':'Blinking Planetary','NGC 7293':'Helix Nebula','NGC 246':'Skull Nebula','NGC 1535':"Cleopatra's Eye",'NGC 253':'Sculptor Galaxy','NGC 4565':'Needle Galaxy','NGC 4631':'Whale Galaxy','NGC 6946':'Fireworks Galaxy','NGC 5128':'Centaurus A','NGC 5139':'Omega Centauri','NGC 104':'47 Tucanae','NGC 2169':'37 Cluster','NGC 2362':'Tau Canis Majoris Cluster','NGC 6818':'Little Gem Nebula','NGC 40':'Bow-Tie Nebula','IC 418':'Spirograph Nebula','NGC 1514':'Crystal Ball Nebula','NGC 2261':"Hubble's Variable Nebula",'NGC 2359':"Thor's Helmet",'NGC 3115':'Spindle Galaxy (Sextans)','NGC 3628':'Hamburger Galaxy','NGC 891':'Silver Sliver Galaxy','NGC 6960':'Veil Nebula, west','NGC 6992':'Veil Nebula, east','NGC 1977':'Running Man Nebula','NGC 1909':'Witch Head Nebula','NGC 2237':'Rosette Nebula','NGC 2264':'Christmas Tree Cluster','NGC 2174':'Monkey Head Nebula','NGC 3372':'Carina Nebula','NGC 2070':'Tarantula Nebula','NGC 6357':'War and Peace Nebula','IC 1805':'Heart Nebula','IC 1848':'Soul Nebula','NGC 2239':'Rosette Cluster','IC 443':'Jellyfish Nebula','IC 434':'Horsehead Nebula','Cl 399':'Coathanger','NGC 6445':'','NGC 4438':'The Eyes','NGC 4435':'The Eyes','NGC 2736':'Pencil Nebula','NGC 1980':'Lower Sword of Orion','NGC 1981':'Upper Sword of Orion','IC 2391':'Omicron Velorum Cluster','NGC 6087':'S Normae Cluster'}
# Catalogues give no usable total brightness for these. Set by hand: mean surface brightness of the brighter part, and its size in arcminutes.
HAND = {'NGC 1499':(24.4,145,40),'IC 405':(24.4,30,19),'IC 434':(25,60,10),'IC 443':(24.9,50,40),'IC 1805':(24.5,60,60),'IC 1848':(24.7,60,30),'IC 5070':(24.3,60,50),'NGC 7000':(23.6,120,100),'NGC 2237':(23.5,80,60),'NGC 2024':(23.3,30,30),'NGC 1977':(23.2,20,10),'NGC 1435':(23.6,30,30),'NGC 1909':(25,180,60),'NGC 6888':(23.8,18,12),'NGC 6960':(22.8,70,6),'NGC 6992':(22.7,60,8),'NGC 7023':(22.7,18,18),'IC 5146':(24.2,12,12),'NGC 7635':(24,15,8),'NGC 2174':(23.9,40,30),'NGC 3372':(20.5,120,120),'NGC 2359':(23.2,10,5),'NGC 6188':(24,20,12),'NGC 2736':(23.6,20,1),'NGC 1788':(22,5,3)}
# The brightest part, where the whole hides it: magnitude and size in arcminutes. Estimated from published surface brightness, by hand.
CORE = {'M42':(5.0,5),'M31':(7.0,2),'M8':(7.0,6),'M17':(7.6,6),'M20':(7.9,10),'M16':(8.6,12),'NGC 3372':(6.0,8)}
GALAXY = {'G','GPair','GTrpl','GGroup'}; NEB = {'PN','HII','Neb','EmN','RfN','SNR'}; CL = {'OCl','GCl','Cl+N','*Ass'}
TYPES = {'G':'Galaxy','GPair':'Galaxy pair','GTrpl':'Galaxy trio','GGroup':'Galaxy group','PN':'Planetary nebula','HII':'Glowing gas','Neb':'Nebula','EmN':'Glowing gas','RfN':'Reflection nebula','SNR':'Supernova remnant','OCl':'Open cluster','GCl':'Globular cluster','Cl+N':'Cluster with nebula','*Ass':'Star cloud'}
FORCE_NEB = {'NGC1976','NGC1977','IC1805','IC1848','IC5146','IC2944','NGC6357','NGC7129'}
SKIP = {'NGC2238','NGC2246','NGC6995','IC4703','NGC1432','NGC1973','NGC1975'}
size = lambda s: [float(x) for x in re.findall(r'[\d.]+', s)][:2]
objs, nohand = [], set(HAND)
for r in rows:
    t, cat = r['Type'], r['Name']
    m = int(r['M']) if r['M'] else 0
    if cat == 'NGC5866': m = 102
    elif m in (102, 40): continue
    if t in ('Dup', 'NonEx') or cat in SKIP: continue
    if m == 73: t = '*Ass'
    if t not in TYPES or not r['RA']: continue
    pre, n = re.match(r'([A-Za-z]+)0*(\d+)', cat).groups()
    ngc = f'{pre} {n}'
    if pre not in ('NGC', 'IC', 'Mel', 'M', 'Cl', 'H'): continue
    if re.search('[A-Za-z]', cat[len(pre):]): continue            # parts such as NGC 1234A
    ident = f'M{m}' if m else ngc
    kind = 'g' if t in GALAXY else 'n' if t in NEB or cat in FORCE_NEB else 'c'
    v, b = num(r['V-Mag']), num(r['B-Mag'])
    mag = v if v else (b - (.8 if kind == 'g' else .3 if kind == 'c' else 0) if b else None)
    w, h = num(r['MajAx']), num(r['MinAx'])
    if v and b and v > b + .3: mag = b - .8                       # a few V magnitudes in the catalogue are wrong
    k = num(r['K-Mag'])
    if kind == 'g' and mag and w:                                   # a few magnitudes belong to a nearby star: check them against blue and infrared
        sb = mag + 2.5 * math.log10(math.pi / 4 * w * (h or w) * 3600)
        good = (v and b and -.1 <= b - v <= 1.5) or (k and abs(mag - k - 2.9) <= 1.7)
        if sb < 19.3 or not good and (k or sb < 20.3):
            if mag < 12: print('  fixed' if k else '  dropped', cat, round(mag, 1), k and round(k + 2.9, 1))
            if not k: continue
            mag = k + 2.9
    hand = 0
    if ident == 'M102': mag, w, h = 9.9, 6.6, 3.2
    elif m:
        s = seds[m]; mag = s['mag']; d = size(s["dim"]) or [w or 2.8]; w, h = max(d), min(d)
        assert abs((v or b or mag) - mag) < 2.6, (ident, v, b, mag)
    if t == 'PN' and v: mag = v                                   # the Messier list has blue magnitudes for these
    if ident == 'M16': w, h = 35, 28
    if ngc in HAND:
        sb, w, h = HAND[ngc]; mag = round(sb - 2.5 * math.log10(math.pi / 4 * w * h * 3600), 2); hand = 1; nohand.discard(ngc)
        kind = 'n'
    named = NAMES.get(ident) or NAMES.get(ngc)
    if NAMES.get(ngc) == '': r['Common names'] = ''
    cut = {'g': 12.0, 'n': 12.6, 'c': 9.0}[kind] + (2 if t == 'GCl' else 0)
    if not (m or hand or (mag and w and mag <= cut)): continue
    if kind == 'n' and not (m or hand or named or t == 'PN') and (r['Const'] not in ('Dor', 'Men', 'Tuc', 'Tri') or (w or 0) < 1): continue   # their listed magnitudes belong to a star inside
    o = {'id': ident, 'k': kind, 't': TYPES[t] if cat != 'NGC1976' else 'Glowing gas', 'ra': round(deg(r['RA'], 15), 4), 'de': round(deg(r['Dec'], 1), 4), 'v': round(mag, 1) if mag else None, 'w': round(w, 2) if w else None, 'c': {'Se1':'Ser','Se2':'Ser'}.get(r['Const'], r['Const'])}
    if h and w and h < w * .97: o['h'] = round(h, 2)
    if r['PosAng'] and 'h' in o: o['pa'] = int(float(r['PosAng']))
    if named: o['n'] = named
    elif r['Common names']: o['n'] = r['Common names'].split(',')[0]
    if m: o['x'] = ngc if pre in ('NGC', 'IC') else 'Mel 22'
    if t == 'GCl': o['glob'] = 1
    if t == 'PN': o['pn'] = 1
    if ident in CORE: o['core'] = CORE[ident]
    if hand: o['hand'] = 1; o['even'] = 1
    objs.append(o)
assert not nohand, nohand
ids = [o['id'] for o in objs]; assert len(ids) == len(set(ids)), [i for i in ids if ids.count(i) > 1]
assert sum(i[0] == 'M' and i[1:].isdigit() for i in ids) == 109, sorted(i for i in ids if i[0] == 'M')
for o in objs:
    for a, b in (('Cl ', 'Cr '), ('H ', 'Harvard '), ('Mel ', 'Melotte ')):
        if o['id'].startswith(a): o['id'] = b + o['id'][len(a):]
objs.sort(key=lambda o: o['v'] or 99)
dump = lambda n, d: open(f'{out}/{n}', 'w').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
open(f'{out}/dso.json', 'w').write('[\n' + ',\n'.join(json.dumps(o, ensure_ascii=False, separators=(',', ':')) for o in objs) + '\n]')
from collections import Counter
print(Counter(o['k'] for o in objs))

stars = [(float(r['ra']) * 15, float(r['dec']), float(r['mag']), num(r['ci']) or 0, r['proper']) for r in csv.DictReader(open(hyg)) if r['id'] != '0']
near = sorted([s for s in stars if s[2] <= 6.3], key=lambda s: s[2])
KEEP = [s for s in near if s[4] and s[2] < 2.6 and not s[4].endswith(' B')]
dump('stars.json', {'s': [[round(s[0], 3), round(s[1], 3), round(s[2], 1), round(s[3], 1)] for s in near], 'n': {near.index(s): s[4] for s in KEEP}})
deep = sorted([s for s in stars if 6.3 < s[2] <= 9.2], key=lambda s: s[1])
buf = b''.join(struct.pack('<HhB', round(s[0] / 360 * 65536) % 65536, round(s[1] / 90 * 32767), round(s[2] * 20)) for s in deep)
dump('deep.json', {'n': len(deep), 'b64': base64.b64encode(buf).decode()})
lines = json.load(open(f'{d3}/constellations.lines.json'))['features']
names = {f['id']: f for f in json.load(open(f'{d3}/constellations.json'))['features']}
rd = lambda p: [round(p[0] % 360, 2), round(p[1], 2)]
dump('lines.json', {'l': [[rd(p) for p in l] for f in lines for l in f['geometry']['coordinates']],
  'c': {k: [f['properties']['name'], *rd(f['geometry']['coordinates']), int(f['properties']['rank'])] for k, f in names.items()}})
# Milky Way: small patches of sky that fall inside the outline. A patch is inside when the arc from it to the
# north galactic pole crosses the outline an odd number of times.
import numpy as np
xyz = lambda a, d: np.stack([np.cos(d) * np.cos(a), np.cos(d) * np.sin(a), np.sin(d)], -1)
mw = {f['id']: f for f in json.load(open(f'{d3}/mw.json'))['features']}
pole = xyz(*np.radians([192.8595, 27.1283])) + 1e-6
pts = [(a / math.cos(math.radians(d)) if abs(d) < 88 else a, d) for d in np.arange(-88.5, 90, 2.2) for a in np.arange(0, 360 * math.cos(math.radians(d)), 2.2)]
P = xyz(*np.radians(np.array(pts)).T); level = np.zeros(len(pts), int)
for i in ('ol1', 'ol2', 'ol3', 'ol4'):
    A, B = [], []
    for poly in mw[i]['geometry']['coordinates']:
        for ring in poly:
            v = xyz(*np.radians(np.array(ring)).T); A.append(v); B.append(np.roll(v, -1, 0))
    A, B = np.concatenate(A), np.concatenate(B); N = np.cross(A, B)
    for j, p in enumerate(P):
        n = np.cross(p, pole); sa, sb = A @ n, B @ n
        hit = (sa * sb < 0) & ((N @ p) * (N @ pole) < 0)
        if hit.any():
            q = np.cross(N[hit], n); q *= np.sign(np.sum(q * (A[hit] + B[hit]), 1))[:, None]
            hit = np.sum(q * (p + pole), 1) > 0
        level[j] += int(np.sum(hit)) % 2
dump('mw.json', [[round(a, 1), round(d, 1), int(l)] for (a, d), l in zip(pts, level) if l])
print('milky way', np.bincount(level))
