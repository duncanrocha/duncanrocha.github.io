"""Reads the publication list from INSPIRE into publications.json.

If INSPIRE is down, or its answer looks incomplete, publications.json stays as it was.
Usage: python3 update.py [saved-answer.json]
"""
import datetime, json, re, sys, time, urllib.parse, urllib.request
from pathlib import Path

HERE = Path(__file__).parent
SITE = json.loads((HERE / 'content/site.json').read_text('utf-8'))
KEEP = HERE / 'publications.json'
FIELDS = ('titles,authors.full_name,publication_info,arxiv_eprints.value,dois.value,'
          'document_type,earliest_date,thesis_info')


def fetch():
    url = 'https://inspirehep.net/api/literature?' + urllib.parse.urlencode(
        {'q': f"authors.recid:{SITE['inspire_author']}", 'size': 250, 'sort': 'mostrecent', 'fields': FIELDS})
    for wait in (0, 20, 60):
        time.sleep(wait)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'Accept': 'application/json'}), timeout=60) as r:
                return json.load(r)
        except (OSError, ValueError) as e:
            print('INSPIRE did not answer:', e)
    return None


def short(name):
    """'Wagner, Carlos E.M.' becomes 'C. E. M. Wagner'."""
    last, _, first = name.partition(',')
    parts = re.findall(r'[^\s.]+', first)
    return ' '.join(['-'.join(p[0].upper() + '.' for p in w.split('-') if p) for w in parts] + [last.strip()])


def read(hit):
    m = hit['metadata']
    titles = m['titles']
    title = next((t for t in titles if t.get('source') == 'arXiv'), titles[0])['title']
    p = {'id': str(hit['id']), 'title': title, 'date': m.get('earliest_date', ''),
         'authors': [[short(a['full_name']), a['full_name'] == SITE['inspire_name']] for a in m['authors']]}
    if m.get('arxiv_eprints'):
        p['arxiv'] = m['arxiv_eprints'][0]['value']
    if m.get('dois'):
        p['doi'] = m['dois'][0]['value']
    if 'thesis' in m.get('document_type', []):
        t = m.get('thesis_info', {})
        kind = {'PhD': 'Ph.D. thesis', 'Master': "Master's thesis"}.get(t.get('degree_type'), 'Thesis')
        where = [re.split(r', (?:ROR|GRID):', i['name'])[0] for i in t.get('institutions', [])]
        p['where'] = ', '.join([kind] + where) + (f" ({t['date'][:4]})" if t.get('date') else '')
    for j in m.get('publication_info', []):
        if j.get('journal_title') and (j.get('artid') or j.get('page_start')) and j.get('year'):
            name = re.sub(r'\.(?=\w)', '. ', j['journal_title'])
            p['where'] = ' '.join(filter(None, [name, j.get('journal_volume'), f"({j['year']})", j.get('artid') or j['page_start']]))
            break
    return p


def main():
    old = json.loads(KEEP.read_text('utf-8')) if KEEP.exists() else {'papers': []}
    answer = json.loads(Path(sys.argv[1]).read_text('utf-8')) if len(sys.argv) > 1 else fetch()
    try:
        hits = answer['hits']['hits']
        papers = sorted(map(read, hits), key=lambda p: p['date'], reverse=True)
        whole = len(hits) == answer['hits']['total'] and all(p['title'] and any(me for _, me in p['authors']) for p in papers)
    except (TypeError, KeyError, IndexError, AttributeError) as e:
        print('Could not read the answer:', repr(e))
        papers, whole = [], False
    # INSPIRE sometimes merges two records, so one fewer is fine. A bigger drop is more likely a fault.
    if not whole or not papers or len(papers) < len(old['papers']) - 1:
        print(f"::warning::Kept the last good list of {len(old['papers'])} works. INSPIRE gave {len(papers)}.")
        return
    today = datetime.date.today().isoformat()
    # Saved when something changed, and once a month, so that GitHub doesn't pause the schedule as inactive.
    if papers != old['papers'] or today[:7] != old.get('checked', '')[:7]:
        KEEP.write_text(json.dumps({'checked': today, 'papers': papers}, ensure_ascii=False, indent=1) + '\n', 'utf-8')
        print(f'Saved {len(papers)} works.')
    else:
        print(f'No change: {len(papers)} works.')


if __name__ == '__main__':
    main()
