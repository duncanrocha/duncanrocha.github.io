"""Writes the pages from content/, publications.json and static/. No other software needed.

python3 source/build.py          writes them into source/_site, to look at
python3 source/build.py publish  also puts them at the top of the repository, which is what GitHub shows
"""
import datetime, hashlib, html, json, re, shutil, sys
from pathlib import Path

from icons import ICONS

HERE = Path(__file__).parent
OUT = HERE / '_site'
SITE = json.loads((HERE / 'content/site.json').read_text('utf-8'))
E = html.escape
# Changes with the style sheet, so that browsers don't keep an old copy
STYLE = hashlib.sha256((HERE / 'static/style.css').read_bytes()).hexdigest()[:8]
GREEK = dict(zip('alpha beta gamma delta epsilon varepsilon zeta eta theta iota kappa lambda mu nu xi pi rho sigma tau phi varphi chi psi omega '
                 'Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega to rightarrow sim times pm ell odot infty'.split(),
                 'α β γ δ ε ε ζ η θ ι κ λ μ ν ξ π ρ σ τ φ φ χ ψ ω Γ Δ Θ Λ Ξ Π Σ Φ Ψ Ω → → ∼ × ± ℓ ⊙ ∞'.split()))


def math(title):
    """Turns the simple formulas that titles use, like $\\nu_\\mu$, into HTML."""
    def one(m):
        s = re.sub(r'\\(?:mathrm|text|rm|bar|ensuremath|mathcal)\b\s*', '', m[1])
        s = re.sub(r'\\([A-Za-z]+)\s?', lambda g: GREEK.get(g[1], g[1]), s)
        s = E(s)
        for mark, tag in (('_', 'sub'), (r'\^', 'sup')):
            s = re.sub(mark + r'(?:\{([^{}]*)\}|(.))', lambda g: f'<{tag}>{g[1] or g[2]}</{tag}>', s)
        return re.sub(r'[{}]', '', s)
    return ''.join(one(re.match(r'(.*)', p, re.S)) if i % 2 else E(p) for i, p in enumerate(title.split('$')))


def paper(p, n):
    names = [f'<b>{E(a)}</b>' if me else E(a) for a, me in p['authors']]
    if len(names) > 10:
        me = next(i for i, a in enumerate(p['authors']) if a[1])
        names = names[:3] + (['…', names[me]] if me > 2 else []) + ['et al.']
    links = []
    doi = 'https://doi.org/' + p['doi'] if p.get('doi') else ''
    if p.get('where'):
        links.append(f'<a href="{E(doi)}">{E(p["where"])}</a>' if doi else E(p['where']))
    if p.get('arxiv'):
        links.append(f'<a class="ax" href="https://arxiv.org/abs/{E(p["arxiv"])}">arXiv:{E(p["arxiv"])}</a>')
    if not links:
        links.append(f'<a href="https://inspirehep.net/literature/{E(p["id"])}">INSPIRE</a>')
    return f'<li><span class="n">[{n}]</span><p>{", ".join(names)}, <i>{math(p["title"])}</i>, {", ".join(links)}.</p></li>'


def prose(text):
    out = []
    for block in re.split(r'\n\s*\n', text.strip()):
        s = E(block.strip().replace("'", '’'), quote=False)
        s = re.sub(r'\[([^\]]+)\]\((https?://[^)\s]+)\)', r'<a href="\2">\1</a>', s)
        out.append(f'<h2>{s[3:]}</h2>' if s.startswith('## ') else f'<p>{s}</p>')
    return '\n'.join(out)


def icon(name, extra=''):
    box, d = ICONS[name]
    return f'<svg class="i {name}" viewBox="{box}" aria-hidden="true"{extra}><path d="{d}"/></svg>'


def about():
    return f'<h1>{E(SITE["headline"])}</h1>\n<h2>Biography</h2>\n' + prose((HERE / 'content/about.md').read_text('utf-8'))


def publications():
    d = json.loads((HERE / 'publications.json').read_text('utf-8'))
    ps = d['papers']
    return ('<h1>Publications</h1>\n<ul class="list">\n' + '\n'.join(paper(p, len(ps) - i) for i, p in enumerate(ps)) +
            f'\n</ul>\n<p class="small">This list comes from <a href="https://inspirehep.net/authors/{SITE["inspire_author"]}">INSPIRE</a> and updates itself.</p>')


def talks():
    rows = []
    for line in (HERE / 'content/talks.txt').read_text('utf-8').splitlines():
        if line.strip() and not line.startswith('#'):
            parts = [E(x.strip()) for x in line.split('|')]
            if len(parts) != 3:
                raise SystemExit(f'content/talks.txt: this line needs date | title | event: {line}')
            rows.append(f'<li><h2>{parts[1]}</h2><p class="date">{icon("clock")}{parts[0]}</p><p>{parts[2]}</p></li>')
    return '<h1>Talks and presentations</h1>\n<ul class="talks">\n' + '\n'.join(rows) + '\n</ul>'


PAGES = [('about', '', SITE['name'], about), ('publications', 'publications/', 'Publications', publications), ('talks', 'talks/', 'Talks', talks)]
HEAD = '''<script>try{const t=localStorage.getItem('theme');if(t==='dark'||t==='light')document.documentElement.dataset.theme=t}catch{}</script>'''
FLIP = '''<script>{const r=document.documentElement,b=document.getElementById('flip'),dark=()=>r.dataset.theme?r.dataset.theme==='dark':matchMedia('(prefers-color-scheme: dark)').matches,say=()=>b.setAttribute('aria-label',dark()?'Switch to light mode':'Switch to dark mode');say();b.hidden=false;b.onclick=()=>{r.dataset.theme=dark()?'light':'dark';try{localStorage.setItem('theme',r.dataset.theme)}catch{}say()}}</script>'''


def top(root, here):
    nav = f'<li><a href="{root or "./"}">{E(SITE["name"])}</a></li>'
    nav += ''.join(f'<li><a href="{(root + p) or "./"}"{" aria-current=page" if k == here else ""}>{"About" if k == "about" else E(t)}</a></li>' for k, p, t, _ in PAGES)
    return (f'<header class="top"><nav aria-label="Pages"><ul>{nav}<li><button type="button" id="flip" hidden>{icon("sun")}{icon("moon")}</button></li></ul></nav></header>')


def side(root):
    links = ''.join(f'<li><a href="{E(h)}">{icon(i)}{E(n)}</a></li>' for n, h, i in SITE['links'])
    return (f'<aside><img src="{root}images/portrait.jpg" width="500" height="500" alt="{E(SITE["photo"])}">'
            f'<div class="who"><p class="name">{E(SITE["name"])}</p><p>{E(SITE["pronouns"])}</p><p>{E(SITE["tagline"])}</p></div>'
            f'<ul class="links"><li>{icon("building")}{E(SITE["employer"])}</li>{links}</ul></aside>')


def page(root, here, title, body, path):
    title = SITE['name'] if here == 'about' else f'{title} - {SITE["name"]}'
    can = f'<link rel="canonical" href="{SITE["address"]}/{path}">' if path is not None else '<meta name="robots" content="noindex">'
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{E(title)}</title>
<meta name="description" content="{E(SITE["tagline"])}">
<meta property="og:title" content="{E(title)}">
<meta property="og:description" content="{E(SITE["tagline"])}">
<meta property="og:image" content="{SITE["address"]}/images/portrait.jpg">
{can}
<link rel="icon" href="{root}images/favicon.svg" type="image/svg+xml">
<link rel="icon" href="{root}images/favicon-32x32.png" sizes="32x32">
<link rel="apple-touch-icon" href="{root}images/apple-touch-icon-180x180.png">
<link rel="preload" href="{root}fonts/source-serif-4-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{root}style.css?{STYLE}">
{HEAD}
</head>
<body>
{top(root, here)}
<picture class="strip"><source media="(max-width: 600px)" srcset="{root}images/strip-phone.jpg" width="1200" height="522"><img src="{root}images/strip.jpg" width="2400" height="648" alt=""></picture>
<div class="page">
{side(root)}
<main>
{body}
</main>
</div>
<footer><p>© {datetime.date.today().year} {E(SITE["name"])}. Design based on <a href="https://github.com/academicpages/academicpages.github.io">AcademicPages</a> and <a href="https://mademistakes.com/work/minimal-mistakes-jekyll-theme/">Minimal Mistakes</a>.</p></footer>
{FLIP}
</body>
</html>
'''


def moved(to):
    return f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>This page has moved</title>
<link rel="canonical" href="{SITE["address"]}{to}"><meta http-equiv="refresh" content="0; url={to}"></head>
<body><p>This page has moved to <a href="{to}">{SITE["address"]}{to}</a>.</p></body></html>
'''


def main():
    shutil.rmtree(OUT, ignore_errors=True)
    shutil.copytree(HERE / 'static', OUT)
    for key, path, title, body in PAGES:
        (OUT / path).mkdir(exist_ok=True)
        (OUT / path / 'index.html').write_text(page('../' if path else '', key, title, body(), path), 'utf-8')
    (OUT / '404.html').write_text(page('/', 'missing', 'Page not found', '<h1>Page not found</h1>\n<p>There is no page at this address. The menu has everything on this site.</p>', None), 'utf-8')
    # Addresses of the old site
    for line in (HERE / 'content/moved.txt').read_text('utf-8').splitlines():
        if line.strip() and not line.startswith('#'):
            old, to = line.split()
            f = OUT / (old.strip('/') + ('/index.html' if old.endswith('/') else '' if old.endswith('.html') else '.html'))
            f.parent.mkdir(parents=True, exist_ok=True)
            if f.exists():
                raise SystemExit(f'content/moved.txt: {old} is a page of this site')
            f.write_text(moved(to), 'utf-8')
    urls = ''.join(f'<url><loc>{SITE["address"]}/{p}</loc></url>' for _, p, _, _ in PAGES)
    (OUT / 'sitemap.xml').write_text(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>\n', 'utf-8')
    (OUT / 'robots.txt').write_text(f'Sitemap: {SITE["address"]}/sitemap.xml\n', 'utf-8')


def publish():
    """Copies _site to the top of the repository and removes pages from last time that are gone."""
    top_folder, listing = HERE.parent, HERE / 'written.txt'
    new = sorted(f.relative_to(OUT).as_posix() for f in OUT.rglob('*') if f.is_file())
    for old in listing.read_text('utf-8').splitlines() if listing.exists() else []:
        if old not in new and (top_folder / old).is_file():
            (top_folder / old).unlink()
    for f in new:
        (top_folder / f).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(OUT / f, top_folder / f)
    listing.write_text('\n'.join(new) + '\n', 'utf-8')


if __name__ == '__main__':
    main()
    print('Wrote', sum(f.is_file() for f in OUT.rglob('*')), 'files to _site')
    if sys.argv[1:] == ['publish']:
        publish()
        print('Copied them to the top of the repository')
