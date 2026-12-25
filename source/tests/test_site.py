"""python3 tests/test_site.py : checks the update from INSPIRE, the list and the old addresses."""
import copy, json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from make_fixture import fixture
T = Path(tempfile.mkdtemp()) / 's'
shutil.copytree(Path(__file__).parent.parent, T, ignore=shutil.ignore_patterns('_site', '.git', '__pycache__'))
def run(answer, raw=None):
    (T/'a.json').write_text(raw if raw is not None else json.dumps(answer))
    r = subprocess.run([sys.executable, 'update.py', 'a.json'], cwd=T, capture_output=True, text=True)
    return r, json.loads((T/'publications.json').read_text())
F = fixture(); (T/'publications.json').unlink()
r, d = run(F); assert len(d['papers']) == 12, r
good = d['papers']
def cut(n):
    f = copy.deepcopy(F); f['hits']['hits'] = f['hits']['hits'][:n]; f['hits']['total'] = n; return f
part = copy.deepcopy(F); part['hits']['hits'].pop()
nome = copy.deepcopy(F); nome['hits']['hits'][3]['metadata']['authors'] = [{'full_name': 'Else, Someone'}]
notitle = copy.deepcopy(F); del notitle['hits']['hits'][2]['metadata']['titles']
for name, bad in {'none': None, 'empty': {'hits': {'hits': [], 'total': 0}}, 'error page': {'status': 500, 'message': 'x'}, 'far fewer': cut(6), 'part of the answer': part, 'someone else': nome, 'no title': notitle}.items():
    r, d = run(bad); assert r.returncode == 0 and d['papers'] == good and 'Kept the last good list' in r.stdout, (name, r)
r, d = run(cut(11)); assert len(d['papers']) == 11
new = copy.deepcopy(F)
new['hits']['hits'].insert(0, {'id': '9', 'metadata': {'authors': [{'full_name': f'Person{i}, A.B.'} for i in range(14)] + [{'full_name': 'Rocha, Duncan'}],
  'titles': [{'source': 'arXiv', 'title': 'A <b>test</b> of $e^+e^-\\to\\gamma\\gamma$ & $B_{s}$'}], 'earliest_date': '2027-01-04', 'document_type': ['article'], 'arxiv_eprints': [{'value': '2701.00001'}]}})
new['hits']['total'] = 13
r, d = run(new); assert len(d['papers']) == 13
# INSPIRE down: the real download, pointed at an address that refuses
code = "import update,time,sys;time.sleep=lambda s:0;sys.argv=['u'];update.main()"
r = subprocess.run([sys.executable, '-c', code], cwd=T, capture_output=True, text=True, env={**os.environ, 'HTTPS_PROXY': 'http://127.0.0.1:9', 'https_proxy': 'http://127.0.0.1:9'})
assert 'Kept the last good list of 13' in r.stdout, r
subprocess.run([sys.executable, 'build.py'], cwd=T, check=True, capture_output=True)
pubs = (T/'_site/publications/index.html').read_text()
print(re.search(r'<li><span class="n">\[13\].*', pubs)[0])
assert '\\' not in pubs and pubs.count('<li><span class="n">') == 13
# every page and image of the old site that was Duncan's own still answers
def answers(p):
    s = T/'_site'
    return any(q.is_file() for q in ([s/p.strip('/')/'index.html'] if p.endswith('/') else [s/p[1:], s/(p[1:]+'.html'), s/p[1:]/'index.html']))
old = [l.split()[0] for l in (T/'content/moved.txt').read_text().splitlines() if l and l[0] != '#']
for p in old + ['/', '/publications/', '/publications', '/talks/', '/talks', '/404.html', '/sitemap.xml', '/robots.txt', '/googledd58e354ad3c83a2.html', '/images/profile.jpg', '/images/profile.png', '/images/favicon.ico', '/images/portrait.jpg']:
    assert answers(p), p
assert not (T/'_site/arxiv').exists()
# links and files inside the pages exist
for f in (T/'_site').rglob('*.html'):
    for u in re.findall(r'(?:href|src)="([^"]+)"', f.read_text()):
        if re.match(r'https?:|mailto:|#', u): continue
        u = u.split('?')[0]
        q = (T/'_site'/u[1:]) if u[0] == '/' else (f.parent/u)
        assert (q/'index.html').exists() if q.is_dir() else q.exists(), (f, u)
for u in re.findall(r'url\(([^)]+)\)', (T/'_site/style.css').read_text()): assert (T/'_site'/u).exists(), u
print('All passed.')
