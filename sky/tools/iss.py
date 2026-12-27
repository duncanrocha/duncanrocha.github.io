"""Writes data/iss.json: the newest orbit of the space station, as a two-line element set. Standard library only.
Asks CelesTrak once, and wheretheiss.at if that fails. Keeps the old file when neither has something newer.
Usage: iss.py <out.json>"""
import json, sys, urllib.request
from datetime import datetime, timedelta, timezone

def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'sky-page-refresh/1.0'}), timeout=30) as r:
        if r.status != 200: raise OSError(r.status)
        return r.read(20000).decode('ascii')

def celestrak():
    return [l.rstrip() for l in get('https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE').splitlines() if l[:2] in ('1 ', '2 ')]

def where():
    d = json.loads(get('https://api.wheretheiss.at/v1/satellites/25544/tles')); return [d['line1'], d['line2']]

def good(l):
    add = lambda s: sum(int(c) if c.isdigit() else c == '-' for c in s[:68]) % 10
    return len(l) == 2 and all(len(x) == 69 and x[2:7] == '25544' and add(x) == int(x[68]) for x in l) and l[0][0] == '1' and l[1][0] == '2'

def epoch(l1):
    y = int(l1[18:20]); return datetime(2000 + y, 1, 1, tzinfo=timezone.utc) + timedelta(days=float(l1[20:32]) - 1)

def main(out):
    try: old = json.load(open(out))
    except (OSError, ValueError): old = None
    for f in (celestrak, where):
        try: l = f()
        except Exception as e: print(f.__name__, 'failed:', e); continue
        if not good(l): print(f.__name__, 'gave something else'); continue
        t = epoch(l[0]); print(f.__name__, 'orbit of', t.isoformat())
        if old and epoch(old['l1']) >= t: print('Nothing newer'); return
        json.dump({'epoch': t.isoformat(timespec='seconds'), 'by': 'CelesTrak' if f is celestrak else 'wheretheiss.at', 'l1': l[0], 'l2': l[1]}, open(out, 'w'), indent=1); return
    sys.exit('No orbit could be read')

if __name__ == '__main__': main(sys.argv[1])
