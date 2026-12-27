"""Compares the page's positions and times with Skyfield and JPL's DE421 planet positions. Needs: pip install skyfield de421. Usage: check.py out.json"""
import json, sys, numpy as np
from datetime import datetime, timezone
from skyfield.api import load, Star, wgs84
from skyfield import almanac
from skyfield.vectorlib import VectorFunction
from skyfield.constants import AU_KM
from jplephem.ephem import Ephemeris
import de421
J = Ephemeris(de421)
class Body(VectorFunction):                       # NASA JPL's DE421 numbers, measured from the solar system's center of mass
    center = 0
    def __init__(self, name, target): self.name, self.target = name, target
    @property
    def vector_name(self): return self.name
    def _at(self, t):
        f = lambda n: J.position_and_velocity(n, t.whole, t.tdb_fraction)
        if self.name in ('earth', 'moon'):
            (p, v), (q, w) = f('earthmoon'), f('moon'); k = 1 / (1 + J.EMRAT)
            p, v = (p - q * k, v - w * k) if self.name == 'earth' else (p + q * (1 - k), v + w * (1 - k))
        else: p, v = f(self.name)
        return np.squeeze(p) / AU_KM, np.squeeze(v) / AU_KM, None, None
eph = {n: Body(n.split()[0], i) for n, i in (('sun', 10), ('moon', 301), ('earth', 399), ('mercury', 199), ('venus', 299), ('mars', 499), ('jupiter barycenter', 5), ('saturn barycenter', 6), ('uranus barycenter', 7), ('neptune barycenter', 8))}
eph.update({10: eph['sun'], 5: eph['jupiter barycenter'], 599: eph['jupiter barycenter'], 6: eph['saturn barycenter'], 699: eph['saturn barycenter'], 399: eph['earth'], 301: eph['moon']})
for b in list(eph.values()): b.ephemeris = eph
ts = load.timescale(builtin=True)
B = {'Sun':'sun','Moon':'moon','Mercury':'mercury','Venus':'venus','Mars':'mars','Jupiter':'jupiter barycenter','Saturn':'saturn barycenter','Uranus':'uranus barycenter','Neptune':'neptune barycenter'}
T = lambda ms: ts.from_datetime(datetime.fromtimestamp(ms / 1000, timezone.utc))
sep = lambda a, z, A, Z: np.degrees(np.arccos(np.clip(np.sin(np.radians(a)) * np.sin(np.radians(A)) + np.cos(np.radians(a)) * np.cos(np.radians(A)) * np.cos(np.radians(z - Z)), -1, 1)))
err = {'planets': [], 'fixed': [], 'planet times': [], 'fixed times': [], 'sun times': [], 'twilight': [], 'moon lit': []}
def altat(obs, tgt, t, refr=True):
    a = obs.at(t).observe(tgt).apparent(); return a.altaz(temperature_C=10, pressure_mbar=1010 if refr else 0)
for n in json.load(open(sys.argv[1])):
    top = wgs84.latlon(n['s']['lat'], n['s']['lon']); obs = eph['earth'] + top; obs.ephemeris = eph
    for p in n['pos']:
        tgt = eph[B[p[0]]] if p[0] in B else Star(ra_hours=p[4] / 15, dec_degrees=p[5])
        alt, az, _ = altat(obs, tgt, T(p[1]))
        if alt.degrees > 5: err['planets' if p[0] in B else 'fixed'].append((sep(p[2], p[3], alt.degrees, az.degrees) * 60, p[0]))
    def cross(tgt, horizon, ms, name, key):      # how many minutes until the reference reaches the same height
        t0 = T(ms); a = altat(obs, tgt, t0, False)[0].degrees; t1 = T(ms + 60000); rate = altat(obs, tgt, t1, False)[0].degrees - a
        if abs(rate) > .04: err[key].append((abs((horizon - a) / rate), name))
    for k in ('start', 'end'): cross(eph['sun'], -.8333, n[k], k, 'sun times')
    for x, h in (('astro', -18), ('naut', -12)):
        if n[x]:
            for ms in n[x]: cross(eph['sun'], h, ms, x, 'twilight')
    for b, k, ms in n['bodies']:
        h = -.5667
        if b == 'Moon': d = obs.at(T(ms)).observe(eph['moon']).apparent().distance().km; h -= np.degrees(1737.4 / d)
        cross(eph[B[b]], h, ms, b, 'planet times')
    for i, ra, de, r, t, s in n['rs']:
        st = Star(ra_hours=ra / 15, dec_degrees=de); cross(st, -.5667, r, i, 'fixed times'); cross(st, -.5667, s, i, 'fixed times')
    err['moon lit'].append((abs(almanac.fraction_illuminated(eph, 'moon', T(n['mid'])) - n['lit']) * 100, 'moon'))
unit = {'planets': 'arcmin', 'fixed': 'arcmin', 'moon lit': '% lit'}
for k, v in err.items(): v.sort(reverse=True); print(f"{k:13} n={len(v):5}  worst {v[0][0]:.3f} {unit.get(k, 'min')} ({v[0][1]})  median {np.median([x[0] for x in v]):.3f}")
